import { StrKey } from '@stellar/stellar-sdk'
import { useEffect, useState, type FormEvent } from 'react'
import type { Check, Contact, Rules } from '../airlock'
import { explainError } from '../errors'
import { formatAmount, parseAmount } from '../format'
import { describePath } from '../path'
import { holdSeconds, isBlocked } from '../risk'
import { AddressText } from './AddressText'
import { Signs } from './Signs'

interface Props {
  me: string
  balance: bigint
  rules: Rules
  busy: boolean
  contacts: Contact[]
  names: Record<string, string>
  check: (to: string, amount: bigint) => Promise<Check>
  onSend: (to: string, amount: bigint, hold: number, instant: boolean) => Promise<boolean>
}

function addressProblem(to: string, me: string): string {
  if (!to) return 'Enter the address you want to pay.'
  if (to === me) return 'That is your own address. Enter the address of the person you are paying.'
  if (!StrKey.isValidEd25519PublicKey(to)) {
    return 'This address is not valid. A letter may be missing or wrong, so copy it again.'
  }
  return ''
}

function amountProblem(amount: bigint | null, balance: bigint): string {
  if (amount === null) return 'Enter an amount above 0, for example 5 or 12.50.'
  if (amount > balance) return `You only have ${formatAmount(balance)} XLM.`
  return ''
}

export function SendForm({ me, balance, rules, busy, contacts, names, check, onSend }: Props) {
  const [toText, setToText] = useState('')
  const [amountText, setAmountText] = useState('')
  const [tried, setTried] = useState(false)
  const [answer, setAnswer] = useState<{ key: string; check?: Check; error?: string } | null>(null)

  const to = toText.trim()
  const amount = parseAmount(amountText)
  const toError = addressProblem(to, me)
  const amountError = amountProblem(amount, balance)
  const key = toError || amountError || amount === null ? '' : `${to}:${amount}`
  const current = answer?.key === key ? answer : null
  const checked = current?.check
  const blocked = checked ? isBlocked(checked.signs) : false
  const hold = checked ? holdSeconds(checked.signs) : 0
  const path = checked && !blocked && amount !== null ? describePath(checked.quote, amount, rules, hold) : null

  // Look at this exact payment: how long it would wait, and any warning signs.
  useEffect(() => {
    if (!key) return
    let stale = false
    const timer = setTimeout(() => {
      check(to, amount!).then(
        (answered) => !stale && setAnswer({ key, check: answered }),
        (e) => !stale && setAnswer({ key, error: explainError(e) }),
      )
    }, 400)
    return () => {
      stale = true
      clearTimeout(timer)
    }
    // `key` stands for `to` and `amount`.
  }, [key, check])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (amount === null || !key || !checked || blocked) return
    if (await onSend(to, amount, hold, checked.quote.wait === 0)) {
      setToText('')
      setAmountText('')
      setTried(false)
      setAnswer(null)
    }
  }

  const showToError = toError && (tried || to.length >= 56)
  const showAmountError = amountError && (tried || (amount !== null && amount > balance))

  return (
    <section className="send-side">
      <h2>Send a payment</h2>
      <form onSubmit={submit} noValidate>
        {contacts.length > 0 && (
          <div className="field">
            <label htmlFor="contact">Choose a contact, or enter an address below</label>
            <select id="contact" value={contacts.some((c) => c.address === to) ? to : ''} onChange={(e) => setToText(e.target.value)}>
              <option value="">Someone else</option>
              {contacts.map((c) => (
                <option key={c.address} value={c.address}>
                  {names[c.address] ?? `${c.address.slice(0, 6)}…${c.address.slice(-6)}`}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="to">Address to pay</label>
          <input
            id="to"
            value={toText}
            onChange={(e) => setToText(e.target.value)}
            aria-invalid={Boolean(showToError)}
            aria-describedby={showToError ? 'to-error' : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          {showToError && (
            <p className="field-error" id="to-error">
              {toError}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="amount">Amount in XLM</label>
          <input
            id="amount"
            className="amount-input"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-invalid={Boolean(showAmountError)}
            aria-describedby={showAmountError ? 'amount-error' : undefined}
            autoComplete="off"
          />
          {showAmountError && (
            <p className="field-error" id="amount-error">
              {amountError}
            </p>
          )}
        </div>

        {key && (
          <div className={`check ${blocked ? 'blocked' : ''}`} aria-live="polite">
            <p>{blocked ? 'You entered:' : names[to] ? `You are paying ${names[to]}:` : 'You are paying:'}</p>
            <AddressText address={to} />
            {!current && <p>Checking this address…</p>}
            {current?.error && <p className="field-error">{current.error}</p>}
            {checked && <Signs signs={checked.signs} address={to} names={names} />}
            {path && (
              <>
                <p className="path">{path.title}</p>
                <p>{path.detail}</p>
              </>
            )}
          </div>
        )}
        <button disabled={busy || (key !== '' && !checked) || blocked}>
          {amount !== null ? `Send ${formatAmount(amount)} XLM` : 'Send'}
        </button>
      </form>
    </section>
  )
}
