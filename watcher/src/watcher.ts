import { parseGuardianLink } from '../../web/src/path'
import { PENDING, type Chain, type Transfer } from './chain'
import { changeAlert, contactAlert, following, HELP, paymentAlert } from './messages'
import type { Message, Seen, State } from './state'
import type { Telegram, Update } from './telegram'

/** Payment numbers looked up at the same time. */
const BATCH = 10
/** The newest block can be a few seconds behind the clock. */
const MARGIN = 6
const FIRST_RETRY = 10
const LAST_RETRY = 3600
/** Most people one chat can get alerts for. */
export const MAX_OWNERS = 20

interface Options {
  state: State
  chain: Chain
  telegram?: Telegram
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
  appUrl,
  onlyOwners = [],
  now = () => Date.now() / 1000,
  log = console.log,
}: Options) {
  const chatsOf = (owner: string) =>
    Object.keys(state.subs)
      .filter((chat) => state.subs[chat][owner])
      .map(Number)
  const tell = (message: Message) => void state.outbox.push(message)

  function found(id: number, t: Transfer) {
    if (t.status !== PENDING) return
    state.open[id] = { owner: t.owner, releaseAt: Number(t.release_at), tries: 0, retryAt: 0 }
    for (const chat of chatsOf(t.owner)) tell({ chat, text: paymentAlert(t, now()), owner: t.owner })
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
        if (p.change !== null && p.change !== seen.change) {
          tell({ chat, text: changeAlert(owner, p.change, now()), owner })
        }
        for (const c of p.contacts.filter((c) => !seen.contacts.includes(contactKey(c)))) {
          tell({ chat, text: contactAlert(owner, c.address, c.since, now()), owner })
        }
        state.subs[chat][owner] = { change: p.change, contacts: p.contacts.map(contactKey) }
      }
    }
  }

  let delivering = false
  async function deliver() {
    if (!telegram || delivering) return
    delivering = true
    try {
      while (state.outbox.length > 0) {
        const { chat, text, owner } = state.outbox[0]
        const result = await telegram.send(chat, text, owner && `${appUrl.replace(/\/$/, '')}/#/guardian/${owner}`)
        if (result === 'retry') return
        if (result === 'gone') {
          delete state.subs[chat]
          state.outbox = state.outbox.filter((m) => m.chat !== chat)
        } else {
          state.outbox.shift()
        }
      }
    } finally {
      delivering = false
    }
  }

  async function follow(chat: number, owner: string): Promise<Message> {
    const subs = state.subs[chat] ?? {}
    if (!subs[owner] && Object.keys(subs).length >= MAX_OWNERS) {
      return { chat, text: `You already get alerts for ${MAX_OWNERS} people, which is the limit.` }
    }
    let p
    try {
      p = await chain.protection(owner)
    } catch (e) {
      log(`Could not look up an owner: ${reason(e)}`)
      return { chat, text: 'I could not reach the Stellar network, so alerts are not on yet. Please send that again in a minute.' }
    }
    if (!p) return { chat, text: 'Airlock is not turned on for that address. Ask the person you protect to send their link again.' }
    const seen: Seen = { change: p.change, contacts: p.contacts.map(contactKey) }
    state.subs[chat] = { ...state.subs[chat], [owner]: seen }
    const waiting = Object.values(state.open).filter((o) => o.owner === owner).length
    const change = p.change === null ? '' : `\n\n${changeAlert(owner, p.change, now())}`
    return { chat, text: following(owner, waiting) + change, owner }
  }

  /** Answers one Telegram message. `/start <address>` is what the link in the web app sends. */
  async function answer({ message }: Update) {
    if (!message?.text || message.chat.type !== 'private') return
    const chat = message.chat.id
    const text = message.text.trim().replace(/^\/start\s*/, '')
    const owner = parseGuardianLink(text)
    if (owner) return tell(await follow(chat, owner))
    if (text === '/stop') {
      delete state.subs[chat]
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
  }
}
