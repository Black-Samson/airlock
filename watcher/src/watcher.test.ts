import { describe, expect, it } from 'vitest'
import { XLM, type Chain, type Protection, type Transfer } from './chain'
import { emptyState } from './state'
import type { Delivery, Update } from './telegram'
import { createWatcher } from './watcher'

const OWNER = `G${'A'.repeat(55)}`
const OTHER = `G${'B'.repeat(55)}`
const SHOP = `G${'C'.repeat(55)}`
const CHAT = 7

function setUp(onlyOwners: string[] = []) {
  const time = { now: 1000 }
  const transfers: Transfer[] = []
  const protection: Protection = { guardian: null, change: null, contacts: [] }
  const broken = new Set<number>()
  const released: number[] = []
  const sent: { chat: number; text: string; link?: string }[] = []
  const inbox: Update[] = []
  const net: { delivery: Delivery; down: boolean } = { delivery: 'sent', down: false }
  const chain: Chain = {
    transfer: async (id) => transfers[id - 1] ?? null,
    protection: async (owner) => {
      if (net.down) throw new Error('down')
      return owner === OWNER ? structuredClone(protection) : null
    },
    release: async (id) => {
      if (broken.has(id)) throw new Error('no such account')
      transfers[id - 1].status = 1
      released.push(id)
      return 'hash'
    },
  }
  const state = emptyState()
  const watcher = createWatcher({
    state,
    chain,
    telegram: {
      updates: async () => inbox.splice(0),
      send: async (chat, text, link) => {
        if (net.delivery === 'sent') sent.push({ chat, text, link })
        return net.delivery
      },
    },
    appUrl: 'https://airlock.example/',
    onlyOwners,
    now: () => time.now,
    log: () => {},
  })
  const pay = (over: Partial<Transfer> = {}) =>
    transfers.push({
      owner: OWNER, to: SHOP, token: XLM, amount: 50_000_000n, release_at: BigInt(time.now + 120), status: 0, held: false, ...over,
    })
  let update = 0
  const say = async (text: string, type = 'private') => {
    inbox.push({ update_id: ++update, message: { text, chat: { id: CHAT, type } } })
    await watcher.listen()
    return sent.at(-1)?.text
  }
  return { time, transfers, protection, broken, released, sent, net, state, watcher, pay, say }
}

describe('releasing', () => {
  it('releases a payment only when its wait is over', async () => {
    const t = setUp()
    t.pay()
    await t.watcher.tick()
    t.time.now += 119
    await t.watcher.tick()
    expect(t.released).toEqual([])
    t.time.now += 10
    await t.watcher.tick()
    await t.watcher.tick()
    expect(t.released).toEqual([1])
    expect(t.state.open).toEqual({})
  })
  it('finds every payment, also more than one batch, and skips finished ones', async () => {
    const t = setUp()
    for (let i = 0; i < 25; i++) t.pay({ status: i % 2 })
    await t.watcher.tick()
    expect(t.state.nextId).toBe(26)
    expect(Object.keys(t.state.open)).toHaveLength(13)
  })
  it('leaves a payment alone that was cancelled while waiting', async () => {
    const t = setUp()
    t.pay()
    await t.watcher.tick()
    t.transfers[0].status = 2
    t.time.now += 200
    await t.watcher.tick()
    expect(t.released).toEqual([])
    expect(t.state.open).toEqual({})
  })
  it('keeps going when one payment cannot be delivered, and tries it again later', async () => {
    const t = setUp()
    t.pay()
    t.pay()
    t.broken.add(1)
    t.time.now += 200
    await t.watcher.tick()
    expect(t.released).toEqual([2])
    t.broken.clear()
    await t.watcher.tick()
    expect(t.released).toEqual([2])
    t.time.now += 10
    await t.watcher.tick()
    expect(t.released).toEqual([2, 1])
  })
  it('can be limited to some owners', async () => {
    const t = setUp([OTHER])
    t.pay()
    t.pay({ owner: OTHER })
    t.time.now += 200
    await t.watcher.tick()
    expect(t.released).toEqual([2])
  })
})

describe('alerts', () => {
  it('turns on from the link in the web app, and links back to the guardian page', async () => {
    const t = setUp()
    expect(await t.say(`/start ${OWNER}`)).toMatch(/You now get alerts/)
    t.pay({ held: true })
    await t.watcher.tick()
    await t.watcher.tick()
    expect(t.sent).toHaveLength(2)
    expect(t.sent[1].text).toMatch(/5 XLM is waiting[^]*unusual[^]*in 2 minutes/)
    expect(t.sent[1].link).toBe(`https://airlock.example/#/guardian/${OWNER}`)
  })
  it('only tells people about the owners they follow', async () => {
    const t = setUp()
    await t.say(OWNER)
    t.pay({ owner: OTHER })
    await t.watcher.tick()
    expect(t.sent).toHaveLength(1)
  })
  it('tells once about a new contact and a waiting change', async () => {
    const t = setUp()
    t.protection.contacts.push({ address: OTHER, since: 1 })
    await t.say(OWNER)
    t.protection.contacts.push({ address: SHOP, since: t.time.now + 86400 })
    t.protection.change = t.time.now + 86400
    await t.watcher.tick()
    await t.watcher.tick()
    expect(t.sent).toHaveLength(3)
    expect(t.sent[1].text).toMatch(/change their protection/)
    expect(t.sent[2].text).toContain(SHOP)
  })
  it('mentions a change that was already waiting', async () => {
    const t = setUp()
    t.protection.change = t.time.now + 60
    expect(await t.say(OWNER)).toMatch(/in 1 minute/)
  })
  it('keeps an alert until Telegram accepts it', async () => {
    const t = setUp()
    await t.say(OWNER)
    t.net.delivery = 'retry'
    t.pay()
    await t.watcher.tick()
    expect(t.state.outbox).toHaveLength(1)
    t.net.delivery = 'sent'
    await t.watcher.tick()
    expect(t.sent).toHaveLength(2)
    expect(t.state.outbox).toEqual([])
  })
  it('forgets a chat that blocked the bot', async () => {
    const t = setUp()
    await t.say(OWNER)
    t.net.delivery = 'gone'
    t.pay()
    await t.watcher.tick()
    expect(t.state.subs).toEqual({})
    expect(t.state.outbox).toEqual([])
  })
  it('answers /list, /stop and anything else', async () => {
    const t = setUp()
    expect(await t.say('/start')).toMatch(/Send me your guardian link/)
    await t.say(OWNER)
    expect(await t.say('/list')).toContain(OWNER)
    expect(await t.say('/stop')).toMatch(/off/)
    t.pay()
    await t.watcher.tick()
    expect(t.sent.at(-1)!.text).toMatch(/off/)
  })
  it('says so when alerts could not be turned on', async () => {
    const t = setUp()
    expect(await t.say(OTHER)).toMatch(/not turned on/)
    t.net.down = true
    expect(await t.say(OWNER)).toMatch(/not on yet/)
    expect(t.state.subs).toEqual({})
  })
  it('ignores group chats', async () => {
    const t = setUp()
    expect(await t.say(OWNER, 'group')).toBeUndefined()
  })
})
