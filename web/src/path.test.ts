import { describe, expect, it } from 'vitest'
import { formatClock } from './format'
import { canConfirm, describePath, parsePaymentLink } from './path'

const rules = { confirm_limit: 100n, confirm_total: 200n, small_limit: 100n }
const title = (wait: number, contact: boolean, amount: bigint, r = rules, confirmLeft = r.confirm_limit) =>
  describePath({ wait, contact, confirmLeft }, amount, r).title

describe('payment paths', () => {
  it('says which way a payment goes', () => {
    expect(title(0, true, 50n)).toBe('Instant (contact)')
    expect(title(600, false, 100n)).toBe('Waiting 10 minutes — ask the receiver to confirm to skip the wait')
    expect(title(86400, false, 101n)).toBe('Waiting 24 hours — big payment to a new address')
    expect(title(86400, true, 101n)).toBe('Waiting 24 hours — above your limit for trusted contacts')
  })
  it('does not offer confirming when it is off', () => {
    expect(title(600, false, 50n, { ...rules, confirm_limit: 0n })).toBe('Waiting 10 minutes — new address')
  })
  it('explains when the daily total is used up', () => {
    expect(title(600, false, 50n, rules, 40n)).toBe('Waiting 10 minutes — confirming is used up for today')
    expect(title(600, false, 40n, rules, 40n)).toMatch(/ask the receiver/)
  })
  it('puts a risk hold first, and never shortens a wait', () => {
    const held = (wait: number, hold: number) => describePath({ wait, contact: false, confirmLeft: 100n }, 5n, rules, hold)
    expect(held(600, 86400).title).toBe('Waiting 24 hours — something looks unusual')
    expect(held(172800, 86400).title).toMatch(/^Waiting 2 days/)
    expect(held(600, 86400).detail).toMatch(/cannot skip/)
  })
  it('never offers to skip a wait the risk check asked for', () => {
    expect(canConfirm({ amount: 1n, held: true }, 100n)).toBe(false)
    expect(canConfirm({ amount: 100n, held: false }, 100n)).toBe(true)
    expect(canConfirm({ amount: 101n, held: false }, 100n)).toBe(false)
  })
})

it('reads payment links', () => {
  expect(parsePaymentLink(' https://airlock.example/#/receive/12 ')).toBe(12n)
  expect(parsePaymentLink('12')).toBe(12n)
  for (const bad of ['', 'hello', 'https://airlock.example/', '#/receive/', '-1']) expect(parsePaymentLink(bad)).toBeNull()
})

it('fits the time in a ring', () => {
  expect([581, 5, 7200, 86400, 172800].map(formatClock)).toEqual(['9:41', '0:05', '2 h', '24 h', '2 days'])
})
