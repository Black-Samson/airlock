import { expect, it } from 'vitest'
import { describeChange } from './change'
import { guardianPath, parseGuardianLink, parseGuardianTarget } from './path'

const A = 'GDJDLONTBAMVJCEIZSAM7RZ3C5ORKA6SX4QR6UVQRUFN35N3SBSKN6CZ'
const rules = {
  contact_limit: 10n ** 9n,
  small_limit: 10n ** 9n,
  small_delay: 600n,
  large_delay: 86_400n,
  confirm_limit: 10n ** 9n,
  confirm_total: 2n * 10n ** 9n,
}

it('lists only what a change would do, in plain words', () => {
  const next = { rules: { ...rules, small_delay: 120n, confirm_limit: 0n }, guardian: undefined, effective_at: 1n }
  expect(describeChange({ rules, guardian: A }, next)).toEqual([
    { what: 'Guardian', from: A, to: 'nobody' },
    { what: 'Wait for a new address', from: '10 minutes', to: '2 minutes' },
    { what: 'One receiver can confirm per day', from: '100 XLM', to: '0 XLM' },
  ])
  expect(describeChange({ rules, guardian: null }, { rules, guardian: undefined, effective_at: 1n })).toEqual([])
})

it('reads guardian links', () => {
  expect(parseGuardianLink(` https://airlock.example/#/guardian/${A} `)).toBe(A)
  expect(parseGuardianLink(A)).toBe(A)
  for (const bad of ['', 'G123', `#/receive/${A}`, `${A}X`, `#/guardian/${A}/7/steal`]) expect(parseGuardianLink(bad)).toBeNull()
})

it('reads the payment and action from an alert button', () => {
  const link = `https://airlock.example/#${guardianPath(A, { id: 82, action: 'approve' })}`
  expect(parseGuardianLink(link)).toBe(A)
  expect(parseGuardianTarget(link)).toEqual({ id: 82n, action: 'approve' })
  expect(parseGuardianTarget(`#/guardian/${A}/9/cancel`)).toEqual({ id: 9n, action: 'cancel' })
  expect(parseGuardianTarget(`#/guardian/${A}`)).toBeNull()
})

it('reads links and addresses pasted with spaces or line breaks', () => {
  expect(parseGuardianLink(`https://airlock.example/#/guardian/${A.slice(0, 20)}\n${A.slice(20)}`)).toBe(A)
  expect(parseGuardianLink(A.match(/.{1,4}/g)!.join(' '))).toBe(A)
})
