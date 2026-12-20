import { describe, expect, it } from 'vitest'
import { addressGroups, cleanAddress, formatAmount, formatBalance, formatWait, parseAmount } from './format'
import { contractFailure, explainError } from './errors'

describe('amounts', () => {
  it('parses without rounding', () => {
    expect(parseAmount('5')).toBe(50_000_000n)
    expect(parseAmount(' 0.0000001 ')).toBe(1n)
    expect(parseAmount('12.5')).toBe(125_000_000n)
  })
  it('refuses anything unclear', () => {
    for (const bad of ['', '0', '-1', '1,5', '1e3', '1.12345678', 'abc', '.5']) expect(parseAmount(bad)).toBeNull()
  })
  it('formats back', () => {
    expect(formatAmount(12_345_000_000n)).toBe('1,234.5')
    expect(formatAmount(1n)).toBe('0.0000001')
    expect(formatBalance(99_998_807_746n)).toBe('9,999.88')
  })
})

describe('waits', () => {
  it('uses plain words', () => {
    expect(formatWait(120)).toBe('2 minutes')
    expect(formatWait(61)).toBe('1 minute 1 second')
    expect(formatWait(86400)).toBe('24 hours')
    expect(formatWait(3 * 86400 + 3600)).toBe('3 days 1 hour')
    expect(formatWait(3605)).toBe('1 hour')
    expect(formatWait(-4)).toBe('0 seconds')
  })
})

it('groups addresses in fours', () => expect(addressGroups('GABCDEFG')).toEqual(['GABC', 'DEFG']))

describe('errors', () => {
  it('explains contract errors', () => {
    expect(explainError(new Error('HostError: Error(Contract, #6)'))).toBe('The wait isn’t over yet.')
  })
  it('does not mistake a token balance error for "too many waiting"', () => {
    const msg = 'HostError: Error(Contract, #10) ... "balance is not sufficient to spend"'
    expect(explainError(new Error(msg))).toMatch(/Not enough test money/)
  })
  const AIRLOCK = 'CAIRLOCK', TOKEN = 'CTOKEN'
  const errorEvent = (contract_id: string) => ({ event: { contract_id, body: { v0: { topics: [{ symbol: 'error' }] } } } })
  const call = { event: { contract_id: AIRLOCK, body: { v0: { topics: [{ symbol: 'fn_call' }] } } } }
  it('tells the token’s error 10 (not enough money) from Airlock’s (too many waiting)', () => {
    const fromToken = contractFailure('HostError: Error(Contract, #10)', [call, errorEvent(TOKEN), errorEvent(AIRLOCK)], AIRLOCK)
    expect(fromToken.token).toBe(true)
    expect(explainError(fromToken)).toBe('Not enough test money.')
    const fromAirlock = contractFailure('HostError: Error(Contract, #10)', [call, errorEvent(AIRLOCK)], AIRLOCK)
    expect(explainError(fromAirlock)).toMatch(/too many payments waiting/)
  })
  it('explains the common refusals in plain words', () => {
    const say = (n: number) => explainError(contractFailure(`HostError: Error(Contract, #${n})`, [errorEvent(AIRLOCK)], AIRLOCK))
    expect(say(5)).toMatch(/already left or was cancelled/)
    expect(say(6)).toBe('The wait isn’t over yet.')
    expect(say(7)).toBe('Only the sender or their guardian can do this.')
  })
})

describe('pasted addresses', () => {
  const A = 'GCB3YYP6QZBAEF44XL7WJLXCMPEFVUHH5GMYN75K775ES45DGQQBMVM2'
  it('drops the spaces and line breaks that copying adds', () => {
    expect(cleanAddress(` ${addressGroups(A).join(' ')}\n`)).toBe(A)
    expect(cleanAddress('GCB3 YYP6\r\nQZBA\tEF44')).toBe('GCB3YYP6QZBAEF44')
  })
})
