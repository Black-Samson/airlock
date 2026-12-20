import { guardianPath, parseGuardianLink } from '../../web/src/path'
import { PENDING, type Chain, type Transfer } from './chain'
import { changeAlert, contactAlert, following, HELP, paymentAlert, reminder } from './messages'
import { webChat, type Push, type Subscription } from './push'
import type { Delivery, Message, State } from './state'
import type { LinkButton, Telegram, Update } from './telegram'

/** Payment numbers looked up at the same time. */
const BATCH = 10
/** The newest block can be a few seconds behind the clock. */
const MARGIN = 6
const FIRST_RETRY = 10
const LAST_RETRY = 3600
/** How long before a weaker setting can be applied guardians are warned again. */
const REMIND_BEFORE = 3600
/** An alert that could not be delivered for a day is no longer news. */
const KEEP_MESSAGES = 86_400
/** Most people one chat can get alerts for. */
export const MAX_OWNERS = 20
export const MAX_BROWSERS = 2000

interface Options {
  state: State
  chain: Chain
  telegram?: Telegram
  push?: Push
  appUrl: string
  /** Release only these owners' payments. Empty means everyone's. */
  onlyOwners?: string[]
  /** Seconds. */
  now?: () => number
  log?: (text: string) => void
}

const contactKey = (c: { address: string; since: number }) => `${c.address}:${c.since}`
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e)).split('\n')[0]

export function createWatcher({
  state,
  chain,
  telegram,
  push,
  appUrl,
  onlyOwners = [],
  now = () => Date.now() / 1000,
  log = console.log,
}: Options) {
  const chatsOf = (owner: string) => Object.keys(state.subs).filter((chat) => state.subs[chat][owner])
  const tell = (message: Omit<Message, 'at'>) => void state.outbox.push({ ...message, at: now() })
  const forget = (chat: string) => {
    delete state.subs[chat]
    delete state.browsers[chat]
  }

  function found(id: number, t: Transfer) {
    if (t.status !== PENDING) return
    state.open[id] = { owner: t.owner, releaseAt: Number(t.release_at), tries: 0, retryAt: 0 }
    for (const chat of chatsOf(t.owner)) tell({ chat, text: paymentAlert(t, now()), owner: t.owner, payment: id })
  }

  /** Payments are numbered 1, 2, 3…, so reading on until there is no next one finds them all. */
  async function findPayments() {
    for (;;) {
      const batch = await Promise.all(Array.from({ length: BATCH }, (_, i) => chain.transfer(state.nextId + i)))
      for (const t of batch) {
        if (!t) return
        found(state.nextId, t)
        state.nextId++
      }
    }
  }

  async function releaseDue() {
    for (const [id, open] of Object.entries(state.open)) {
      if (now() < Math.max(open.releaseAt + MARGIN, open.retryAt)) continue
      if (onlyOwners.length > 0 && !onlyOwners.includes(open.owner)) continue
      try {
        const t = await chain.transfer(Number(id))
        if (t?.status === PENDING) log(`Released payment ${id}: ${await chain.release(Number(id))}`)
        delete state.open[id]
      } catch (e) {
        // One payment that cannot be delivered must not hold up the others.
        open.retryAt = now() + Math.min(FIRST_RETRY * 2 ** open.tries, LAST_RETRY)
        open.tries++
        log(`Could not release payment ${id}, will try again: ${reason(e)}`)
      }
    }
  }

  /** Tells guardians about new contacts and waiting changes: both make protection weaker. */
  async function findWeakerSettings() {
    const owners = new Set(Object.values(state.subs).flatMap((subs) => Object.keys(subs)))
    for (const owner of owners) {
      const p = await chain.protection(owner)
      if (!p) continue
      for (const chat of chatsOf(owner)) {
        const seen = state.subs[chat][owner]
        const remind = p.change !== null && p.change !== seen.reminded && now() >= p.change - REMIND_BEFORE
        if (p.change !== null && remind) {
          tell({ chat, text: reminder(owner, p.change, now()), owner })
        } else if (p.change !== null && p.change !== seen.change) {
          tell({ chat, text: changeAlert(owner, p.change, now()), owner })
        }
        for (const c of p.contacts.filter((c) => !seen.contacts.includes(contactKey(c)))) {
          tell({ chat, text: contactAlert(owner, c.address, c.since, now()), owner })
        }
        state.subs[chat][owner] = {
          change: p.change,
          reminded: remind ? p.change! : seen.reminded,
          contacts: p.contacts.map(contactKey),
        }
      }
    }
  }

  /** Each opens the guardian page; Cancel and Approve also point it at the payment. Nothing happens without a press there. */
  function buttons({ owner, payment }: Message): LinkButton[] {
    if (!owner) return []
    const page = (path: string) => `${appUrl.replace(/\/$/, '')}/#${path}`
    const open = { text: 'Open guardian page', url: page(guardianPath(owner)) }
    if (payment === undefined) return [open]
    return [
      { text: 'Cancel it', url: page(guardianPath(owner, { id: payment, action: 'cancel' })) },
      { text: 'Approve', url: page(guardianPath(owner, { id: payment, action: 'approve' })) },
      open,
    ]
  }

  async function send(message: Message): Promise<Delivery> {
    const { chat, text, owner, payment } = message
    if (chat.startsWith('web:')) {
      const to = state.browsers[chat]
      if (!to) return 'gone'
      return push ? push.send(to, text, owner, payment) : 'retry'
    }
    return telegram ? telegram.send(chat, text, buttons(message)) : 'retry'
  }

  let delivering = false
  async function deliver() {
    if (delivering) return
    delivering = true
    // A chat that cannot be reached now waits for the next round and does not hold up the others.
    const later = new Set<string>()
    try {
      state.outbox = state.outbox.filter((m) => now() - m.at < KEEP_MESSAGES)
      for (;;) {
        const message = state.outbox.find((m) => !later.has(m.chat))
        if (!message) return
        const result = await send(message)
        if (result === 'retry') {
          later.add(message.chat)
        } else if (result === 'gone') {
          forget(message.chat)
          state.outbox = state.outbox.filter((m) => m.chat !== message.chat)
        } else {
          state.outbox = state.outbox.filter((m) => m !== message)
        }
      }
    } finally {
      delivering = false
    }
  }

  /** Turns alerts on for one chat. Returns what went wrong in plain words, or null. */
  async function follow(chat: string, owner: string): Promise<string | null> {
    // Already following: keep what was seen, so no alert gets lost.
    if (state.subs[chat]?.[owner]) return null
    if (Object.keys(state.subs[chat] ?? {}).length >= MAX_OWNERS) {
      return `You already get alerts for ${MAX_OWNERS} people, which is the limit.`
    }
    let p
    try {
      p = await chain.protection(owner)
    } catch (e) {
      log(`Could not look up an owner: ${reason(e)}`)
      return 'The Stellar network could not be reached, so alerts are not on yet. Please try again in a minute.'
    }
    if (!p) return 'Airlock is not turned on for that address. Ask the person you protect to send their link again.'
    state.subs[chat] = { ...state.subs[chat], [owner]: { change: p.change, contacts: p.contacts.map(contactKey) } }
    const waiting = Object.values(state.open).filter((o) => o.owner === owner).length
    tell({ chat, text: following(owner, waiting), owner })
    if (p.change !== null) tell({ chat, text: changeAlert(owner, p.change, now()), owner })
    return null
  }

  /** Answers one Telegram message. `/start <address>` is what the link in the web app sends. */
  async function answer({ message }: Update) {
    if (!message?.text || message.chat.type !== 'private') return
    const chat = String(message.chat.id)
    const text = message.text.trim().replace(/^\/start\s*/, '')
    const owner = parseGuardianLink(text)
    if (owner) {
      if (state.subs[chat]?.[owner]) return tell({ chat, text: `You already get alerts for:\n${owner}`, owner })
      const problem = await follow(chat, owner)
      if (problem) tell({ chat, text: problem })
      return
    }
    if (text === '/stop') {
      forget(chat)
      return tell({ chat, text: 'Alerts are off. Send me a guardian link to turn them on again.' })
    }
    if (text === '/list') {
      const owners = Object.keys(state.subs[chat] ?? {})
      return tell({ chat, text: owners.length ? `You get alerts for:\n\n${owners.join('\n\n')}` : 'You get no alerts yet.' })
    }
    tell({ chat, text: HELP })
  }

  return {
    /** One round. A step that fails is tried again next round and does not stop the others. */
    async tick() {
      for (const step of [findPayments, findWeakerSettings, deliver, releaseDue]) {
        try {
          await step()
        } catch (e) {
          log(`${step.name} failed, will try again: ${reason(e)}`)
        }
      }
    },
    /** Waits for Telegram messages and answers them. */
    async listen() {
      if (!telegram) return
      for (const update of await telegram.updates(state.telegramOffset)) {
        await answer(update)
        state.telegramOffset = update.update_id + 1
      }
      await deliver()
    },
    async followInBrowser(to: Subscription, owner: string) {
      const chat = webChat(to.endpoint)
      if (!state.browsers[chat] && Object.keys(state.browsers).length >= MAX_BROWSERS) {
        return 'Too many browsers get alerts already. Use Telegram instead.'
      }
      state.browsers[chat] = to
      const problem = await follow(chat, owner)
      if (!state.subs[chat]) forget(chat)
      void deliver()
      return problem
    },
    unfollowInBrowser(to: Subscription, owner: string) {
      const chat = webChat(to.endpoint)
      delete state.subs[chat]?.[owner]
      if (Object.keys(state.subs[chat] ?? {}).length === 0) forget(chat)
    },
  }
}
