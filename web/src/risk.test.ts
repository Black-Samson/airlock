import { describe, expect, it } from 'vitest'
import { readPayments, type Operation } from './history'
import { assessRisk, findLookAlike, holdSeconds, isBlocked, type Facts } from './risk'

const MUM = 'GDJDLONTBAMVJCEIZSAM7RZ3C5ORKA6SX4QR6UVQRUFN35N3SBSKN6CZ'
const OTHER = 'GAAJP2GRS4KVAR6WSKGK4BMD2ZQBWTCF7ZKAKMORVT4R7N3D34LQX2UB'
const fake = (start: number, end: number) => MUM.slice(0, start) + 'X'.repeat(56 - start - end) + MUM.slice(56 - end)
const XLM = 10_000_000n
const DAY = 86_400
const NOW = 1_000 * DAY

const facts = (more: Partial<Facts>): Facts => ({
  to: MUM, amount: 10n * XLM, now: NOW, firstUsed: NOW - 100 * DAY, payments: [], known: [], ...more,
})
const paid = (...amounts: number[]) => amounts.map((a) => ({ to: OTHER, amount: BigInt(a) * XLM }))

describe('look-alike addresses', () => {
  it('catches a matching start, end, or a bit of both', () => {
    for (const f of [fake(5, 0), fake(1, 4), fake(3, 3), fake(4, 4)]) expect(findLookAlike(f, [OTHER, MUM])).toBe(MUM)
  })
  it('leaves the real address and unrelated ones alone', () => {
    expect(findLookAlike(MUM, [MUM])).toBeNull()
    expect(findLookAlike(OTHER, [MUM])).toBeNull()
    expect(findLookAlike(fake(2, 2), [MUM])).toBeNull()
  })
  it('blocks the payment and names the address it imitates', () => {
    const signs = assessRisk(facts({ to: fake(4, 4), payments: [{ to: MUM, amount: XLM }] }))
    expect(isBlocked(signs)).toBe(true)
    expect(signs[0].imitates).toBe(MUM)
  })
})

describe('new accounts', () => {
  it('holds a payment to an address nobody ever used', () => {
    expect(holdSeconds(assessRisk(facts({ firstUsed: null })))).toBe(DAY)
  })
  it('mentions a young account without holding the payment', () => {
    const signs = assessRisk(facts({ firstUsed: NOW - 2 * DAY }))
    expect(signs.map((s) => s.level)).toEqual(['note'])
    expect(signs[0].title).toContain('2 days')
  })
  it('says nothing about old accounts or people already paid', () => {
    expect(assessRisk(facts({}))).toEqual([])
    expect(assessRisk(facts({ firstUsed: NOW - DAY, payments: [{ to: MUM, amount: XLM }] }))).toEqual([])
  })
})

describe('unusual amounts', () => {
  it('holds an amount far above usual', () => {
    const signs = assessRisk(facts({ amount: 80n * XLM, payments: paid(5, 10, 12) }))
    expect(holdSeconds(signs)).toBe(DAY)
    expect(signs[0].why).toContain('about 10 XLM')
  })
  it('allows up to five times the usual, and amounts sent before', () => {
    expect(assessRisk(facts({ amount: 50n * XLM, payments: paid(5, 10, 12) }))).toEqual([])
    expect(assessRisk(facts({ amount: 500n * XLM, payments: paid(5, 5, 5, 500) }))).toEqual([])
  })
  it('does not guess from fewer than three payments', () => {
    expect(assessRisk(facts({ amount: 5000n * XLM, payments: paid(5, 5) }))).toEqual([])
  })
})

describe('payment history', () => {
  // Real operations from the testnet demo: a 50 XLM send and the guardian's cancel.
  const AIR = 'CDITBDIK3NJMM7Z7RWV6IUUN5XS7BEJZH4GORN3UPIBPI3USMO7UY53Y'
  const ME = 'GCB3YYP6QZBAEF44XL7WJLXCMPEFVUHH5GMYN75K775ES45DGQQBMVM2'
  const contract = 'AAAAEgAAAAHRMI0K21LGfz+Nq+RSje3l8JE5Pwzot3R6AvRukmO/TA=='
  const op = (...values: string[]) => ({ type: 'invoke_host_function', parameters: [contract, ...values].map((value) => ({ value })) })
  const send: Operation = op(
    'AAAADwAAAARzZW5k',
    'AAAAEgAAAAAAAAAAg7xh/oZCAhecuv9kruJjyFrQ5+mZhv+q//pJc6M0IBY=',
    'AAAAEgAAAAHXkotywnA8z+r365/0701QSlWouXn8m0UOoshCtNHOYQ==',
    'AAAAEgAAAAAAAAAA0jW5swgZVIiIzIDPxzsXXRUD0r8hH1KwjQrd9buQZKY=',
    'AAAACgAAAAAAAAAAAAAAAB3NZQA=',
    'AAAABQAAAAAAAAAA',
  )
  const cancel: Operation = {
    ...op('AAAADwAAAAZjYW5jZWwAAA=='),
    asset_balance_changes: [{ asset_type: 'native', type: 'transfer', from: AIR, to: ME, amount: '50.0000000' }],
  }
  it('reads Airlock payments and drops cancelled ones', () => {
    expect(readPayments([send], ME, AIR)).toEqual([{ to: MUM, amount: 50n * XLM }])
    expect(readPayments([send, cancel], ME, AIR)).toEqual([])
    expect(readPayments([send, cancel, send], ME, AIR)).toHaveLength(1)
    expect(readPayments([send], OTHER, AIR)).toEqual([])
  })
  it('reads plain payments out, but never payments in', () => {
    const plain: Operation = { type: 'payment', from: ME, to: MUM, amount: '3.5000000', asset_type: 'native' }
    expect(readPayments([plain], ME, AIR)).toEqual([{ to: MUM, amount: 35_000_000n }])
    expect(readPayments([{ ...plain, from: OTHER, to: ME }], ME, AIR)).toEqual([])
  })
})
