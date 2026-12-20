import { afterEach, expect, it, vi } from 'vitest'
import { connectTelegram } from './telegram'

const BUTTONS = [
  { text: 'Cancel it', url: 'https://airlock.example/#/guardian/G/1/cancel' },
  { text: 'Approve', url: 'https://airlock.example/#/guardian/G/1/approve' },
  { text: 'Open guardian page', url: 'https://airlock.example/#/guardian/G' },
]

/** Sends one message through a fake Telegram and returns what was posted. */
async function post(buttons = BUTTONS) {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true })))
  vi.stubGlobal('fetch', fetch)
  expect(await connectTelegram('TOKEN').send('7', 'Hello', buttons)).toBe('sent')
  return JSON.parse((fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body)
}
afterEach(() => vi.unstubAllGlobals())

it('puts Cancel and Approve on one line and the page on the next', async () => {
  const body = await post()
  expect(body.text).toBe('Hello')
  expect(body.reply_markup.inline_keyboard).toEqual([BUTTONS.slice(0, 2), [BUTTONS[2]]])
})

it('writes the page address in the text when it is not https, which Telegram needs for buttons', async () => {
  const body = await post(BUTTONS.map((b) => ({ ...b, url: b.url.replace('https://airlock.example', 'http://localhost:5173') })))
  expect(body.reply_markup).toBeUndefined()
  expect(body.text).toBe('Hello\n\nOpen guardian page: http://localhost:5173/#/guardian/G')
})
