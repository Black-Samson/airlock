import { StrKey } from '@stellar/stellar-sdk'
import { useEffect, useState, type FormEvent } from 'react'
import type { Rules } from '../airlock'
import { explainError } from '../errors'
import { formatAmount, parseAmount } from '../format'
import { describePath, type Quote } from '../path'
import { AddressText } from './AddressText'

interface Props {
  me: string
  balance: bigint
  rules: Rules
  busy: boolean
  quote: (to: string, amount: bigint) => Promise<Quote>
  onSend: (to: string, amount: bigint, waitSeconds: number) => Promise<boolean>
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

export function SendForm({ me, balance, rules, busy, quote, onSend }: Props) {
  const [toText, setToText] = useState('')
  const [amountText, setAmountText] = useState('')
  const [tried, setTried] = useState(false)
  const [answer, setAnswer] = useState<{ key: string; quote?: Quote; error?: string } | null>(null)

  const to = toText.trim()
  const amount = parseAmount(amountText)
  const toError = addressProblem(to, me)
  const amountError = amountProblem(amount, balance)
  const key = toError || amountError || amount === null ? '' : `${to}:${amount}`
  const current = answer?.key === key ? answer : null
  const path = current?.quote && amount !== null ? describePath(current.quote, amount, rules) : null

  // Ask the contract how long this exact payment would wait.
  useEffect(() => {
    if (!key) return
    let stale = false
    const timer = setTimeout(() => {
      quote(to, amount!).then(
        (answered) => !stale && setAnswer({ key, quote: answered }),
        (e) => !stale && setAnswer({ key, error: explainError(e) }),
      )
    }, 400)
    return () => {
      stale = true
      clearTimeout(timer)
    }
    // `key` stands for `to` and `amount`.
  }, [key, quote])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (amount === null || !key || !current?.quote) return
    if (await onSend(to, amount, current.quote.wait)) {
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
          <div className="check" aria-live="polite">
            <p>You are paying:</p>
            <AddressText address={to} />
            {!current && <p>Checking how long this payment waits…</p>}
            {current?.error && <p className="field-error">{current.error}</p>}
            {path && (
              <>
                <p className="path">{path.title}</p>
                <p>{path.detail}</p>
              </>
            )}
          </div>
        )}
        <button disabled={busy || (key !== '' && !current?.quote)}>
          {amount !== null ? `Send ${formatAmount(amount)} XLM` : 'Send'}
        </button>
      </form>
    </section>
  )
}
