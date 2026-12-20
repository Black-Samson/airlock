import { describe, expect, it } from 'vitest'
import { XLM, type Chain, type Protection, type Transfer } from './chain'
import { createHttp } from './http'
import { parseSubscription, type Subscription } from './push'
import { emptyState, type Delivery } from './state'
import type { Update } from './telegram'
import { createWatcher } from './watcher'

const OWNER = `G${'A'.repeat(55)}`
const OTHER = `G${'B'.repeat(55)}`
const SHOP = `G${'C'.repeat(55)}`
const CHAT = 7
const BROWSER: Subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') },
}

function setUp(onlyOwners: string[] = []) {
  const time = { now: 1000 }
  const transfers: Transfer[] = []
  const protection: Protection = { guardian: null, change: null, contacts: [] }
  const broken = new Set<number>()
  const released: number[] = []
  const sent: { chat: string; text: string; buttons?: { text: string; url: string }[] }[] = []
  const inbox: Update[] = []
  const pushed: { to: Subscription; text: string; owner?: string; payment?: number }[] = []
  const net: { delivery: Delivery; push: Delivery; down: boolean } = { delivery: 'sent', push: 'sent', down: false }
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
      send: async (chat, text, buttons) => {
        if (net.delivery === 'sent') sent.push({ chat, text, buttons })
        return net.delivery
      },
    },
    push: {
      send: async (to, text, owner, payment) => {
        if (net.push === 'sent') pushed.push({ to, text, owner, payment })
        return net.push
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
  return { time, transfers, protection, broken, released, sent, pushed, net, state, watcher, pay, say }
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
    const page = `https://airlock.example/#/guardian/${OWNER}`
    expect(t.sent[1].buttons).toEqual([
      { text: 'Cancel it', url: `${page}/1/cancel` },
      { text: 'Approve', url: `${page}/1/approve` },
      { text: 'Open guardian page', url: page },
    ])
    expect(t.sent[0].buttons).toEqual([{ text: 'Open guardian page', url: page }])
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

describe('the one-hour warning', () => {
  it('asks for a veto once, an hour before a change can be applied', async () => {
    const t = setUp()
    await t.say(OWNER)
    await t.watcher.followInBrowser(BROWSER, OWNER)
    t.protection.change = t.time.now + 86_400
    await t.watcher.tick()
    t.time.now += 86_400 - 3601
    await t.watcher.tick()
    expect(t.sent).toHaveLength(2)
    t.time.now += 2
    await t.watcher.tick()
    await t.watcher.tick()
    expect(t.sent).toHaveLength(3)
    expect(t.sent[2].text).toMatch(/^⏰ This change can be applied in 1 hour\. Veto\?/)
    expect(t.pushed.map((p) => p.text).slice(1)).toEqual(t.sent.map((s) => s.text).slice(1))
  })
  it('says nothing when the change was stopped in time, and warns again for a new one', async () => {
    const t = setUp()
    await t.say(OWNER)
    t.protection.change = t.time.now + 86_400
    await t.watcher.tick()
    t.protection.change = null
    t.time.now += 86_000
    await t.watcher.tick()
    expect(t.sent).toHaveLength(2)
    t.protection.change = t.time.now + 86_400
    await t.watcher.tick()
    t.time.now += 86_000
    await t.watcher.tick()
    expect(t.sent.at(-1)!.text).toMatch(/Veto/)
    expect(t.sent).toHaveLength(4)
  })
})

describe('browser alerts', () => {
  it('sends the same alerts as Telegram, until turned off', async () => {
    const t = setUp()
    expect(await t.watcher.followInBrowser(BROWSER, OWNER)).toBeNull()
    await t.say(OWNER)
    t.pay()
    await t.watcher.tick()
    expect(t.pushed).toHaveLength(2)
    expect(t.pushed[1]).toEqual({ to: BROWSER, text: t.sent[1].text, owner: OWNER, payment: 1 })
    t.watcher.unfollowInBrowser(BROWSER, OWNER)
    expect(t.state.browsers).toEqual({})
    t.pay()
    await t.watcher.tick()
    expect(t.pushed).toHaveLength(2)
    expect(t.sent).toHaveLength(3)
  })
  it('turning on twice is harmless', async () => {
    const t = setUp()
    await t.watcher.followInBrowser(BROWSER, OWNER)
    t.protection.contacts.push({ address: SHOP, since: 1 })
    await t.watcher.followInBrowser(BROWSER, OWNER)
    await t.watcher.tick()
    expect(t.pushed).toHaveLength(2)
    expect(t.pushed[1].text).toContain(SHOP)
  })
  it('an unreachable push service does not hold up Telegram', async () => {
    const t = setUp()
    await t.watcher.followInBrowser(BROWSER, OWNER)
    await t.say(OWNER)
    t.net.push = 'retry'
    t.pay()
    await t.watcher.tick()
    expect(t.sent).toHaveLength(2)
    expect(t.state.outbox).toHaveLength(1)
    t.time.now += 90_000
    await t.watcher.tick()
    expect(t.state.outbox).toEqual([])
  })
  it('forgets a browser whose subscription ended', async () => {
    const t = setUp()
    await t.watcher.followInBrowser(BROWSER, OWNER)
    t.net.push = 'gone'
    t.pay()
    await t.watcher.tick()
    expect(t.state.browsers).toEqual({})
    expect(t.state.subs).toEqual({})
  })
  it('only accepts subscriptions of real push services', () => {
    expect(parseSubscription({ ...BROWSER, extra: 1 })).toEqual(BROWSER)
    for (const endpoint of [
      'http://fcm.googleapis.com/x',
      'https://localhost/x',
      'https://169.254.169.254/x',
      'https://fcm.googleapis.com.evil.example/x',
      'https://evilpush.apple.com/x',
      'https://fcm.googleapis.com:8443/x',
      'nonsense',
    ])
      expect(parseSubscription({ ...BROWSER, endpoint }), endpoint).toBeNull()
    expect(parseSubscription({ endpoint: BROWSER.endpoint, keys: { p256dh: 'a', auth: 'b' } })).toBeNull()
    expect(parseSubscription(null)).toBeNull()
  })
  it('turns alerts on and off over http', async () => {
    const t = setUp()
    const http = createHttp({
      publicKey: 'KEY',
      appUrl: 'https://airlock.example/',
      follow: t.watcher.followInBrowser,
      unfollow: t.watcher.unfollowInBrowser,
    })
    await new Promise<void>((done) => http.listen(0, '127.0.0.1', done))
    const base = `http://127.0.0.1:${(http.address() as { port: number }).port}`
    const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', body: JSON.stringify(body) })
    try {
      const key = await fetch(`${base}/push/key`)
      expect(await key.json()).toEqual({ key: 'KEY' })
      expect(key.headers.get('access-control-allow-origin')).toBe('https://airlock.example')
      expect((await post('/push/on', { subscription: BROWSER, owner: OWNER })).status).toBe(200)
      expect(Object.keys(t.state.browsers)).toHaveLength(1)
      expect((await post('/push/on', { subscription: BROWSER, owner: OTHER })).status).toBe(409)
      expect((await post('/push/on', { subscription: BROWSER, owner: 'nobody' })).status).toBe(400)
      expect((await post('/push/on', null)).status).toBe(400)
      expect((await post('/push/on', { x: 'x'.repeat(5000) })).status).toBe(400)
      expect((await post('/push/off', { subscription: BROWSER, owner: OWNER })).status).toBe(200)
      expect(t.state.browsers).toEqual({})
      expect((await fetch(`${base}/other`)).status).toBe(404)
    } finally {
      http.close()
    }
  })
})
