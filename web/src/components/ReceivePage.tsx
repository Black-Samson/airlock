import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { findPayment, PENDING, RELEASED, type Waiting } from '../airlock'
import { explainError, failures } from '../errors'
import { formatAmount, formatClock, formatWait } from '../format'
import { prefersReducedMotion, useNow } from '../hooks'
import { parsePaymentLink } from '../path'
import { AddressText } from './AddressText'
import { Chamber, Ring } from './Chamber'
import { ConnectButtons } from './ConnectButtons'

interface Props {
  /** The payment number from the page address, if there is one. */
  linkId: bigint | null
  address: string | null
  busy: boolean
  onExtension: () => void
  onPractice: () => void
  onConfirm: (p: Waiting) => Promise<boolean>
  onRelease: (p: Waiting) => Promise<boolean>
}
type Found = Awaited<ReturnType<typeof findPayment>>

export function ReceivePage({ linkId, address, busy, onExtension, onPractice, onConfirm, onRelease }: Props) {
  const now = useNow()
  const [text, setText] = useState(linkId === null ? '' : location.href)
  const [formError, setFormError] = useState('')
  const [found, setFound] = useState<Found | 'loading' | { error: string }>('loading')
  const [leaving, setLeaving] = useState(false)

  const load = useCallback(async () => {
    if (linkId !== null) setFound(await findPayment(linkId))
  }, [linkId])

  useEffect(() => {
    if (linkId === null) return
    let stale = false
    const update = () =>
      findPayment(linkId).then(
        (f) => !stale && setFound(f),
        // Keep showing the last answer if a later check fails.
        (e) => !stale && setFound((old) => (old === 'loading' ? { error: explainError(e) } : old)),
      )
    setFound('loading')
    update()
    const timer = setInterval(update, 10_000)
    failures.addEventListener('failed', update)
    return () => {
      stale = true
      clearInterval(timer)
      failures.removeEventListener('failed', update)
    }
  }, [linkId])

  const open = (e: FormEvent) => {
    e.preventDefault()
    const id = parsePaymentLink(text)
    if (id === null) return setFormError('This is not a payment link. Ask the sender to press "Copy link for receiver".')
    setFormError('')
    location.hash = `#/receive/${id}`
  }

  const finish = async (p: Waiting, action: (p: Waiting) => Promise<boolean>) => {
    if (await action(p)) {
      setLeaving(true)
      if (!prefersReducedMotion()) await new Promise((done) => setTimeout(done, 1100))
    }
    await load().catch(() => {})
    setLeaving(false)
  }

  const payment = found !== null && found !== 'loading' && 'id' in found ? found : undefined
  const waiting = payment?.status === PENDING
  const left = payment ? Number(payment.release_at) - now : 0
  const total = payment ? Number(payment.release_at - payment.created_at) : 1

  return (
    <div className="split">
      <section>
        <h1>Receive a payment</h1>
        <form onSubmit={open} noValidate>
          <div className="field">
            <label htmlFor="link">Payment link from the sender</label>
            <input
              id="link"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={formError !== ''}
              aria-describedby={formError ? 'link-error' : undefined}
              autoComplete="off"
              spellCheck={false}
            />
            {formError && (
              <p className="field-error" id="link-error" role="alert">
                {formError}
              </p>
            )}
          </div>
          <button className={linkId === null ? '' : 'second'}>Find the payment</button>
        </form>

        {!address && (
          <>
            <h2>Connect the wallet that is being paid</h2>
            <ConnectButtons busy={busy} onExtension={onExtension} onPractice={onPractice} />
          </>
        )}
        {address && (
          <div className="own-address">
            <h2>Your address</h2>
            <p>Give this to people who want to pay you.</p>
            <AddressText address={address} />
          </div>
        )}
      </section>

      <section className="waiting-side">
        <Chamber open={leaving ? 'outer' : undefined} sides={['Sender', 'You']}>
          {linkId === null && <p className="empty">Paste a payment link to see the payment here.</p>}
          {linkId !== null && found === 'loading' && <p className="empty">Looking for the payment…</p>}
          {linkId !== null && found === null && <p className="empty">There is no payment with this link. Ask the sender for a new one.</p>}
          {found && found !== 'loading' && 'error' in found && <p className="empty">{found.error}</p>}
          {linkId !== null && payment && (
            <ul>
              <li className={leaving ? 'released' : ''}>
                <Ring left={waiting ? left / total : 0}>
                  <strong className="clock">
                    {waiting ? (left > 0 ? formatClock(left) : 'Ready') : payment.status === RELEASED ? 'Paid' : 'Stopped'}
                  </strong>
                </Ring>
                <div className="item">
                  <p className="amount">{formatAmount(payment.amount)} XLM</p>
                  {!waiting && (
                    <p>
                      {payment.status === RELEASED
                        ? 'This payment has gone through.'
                        : 'This payment was cancelled. The money went back to the sender.'}
                    </p>
                  )}
                  {waiting && left > 0 && <p>Can be collected in {formatWait(left)}, unless the sender cancels.</p>}
                  <p>Paid to:</p>
                  <AddressText address={payment.to} />
                </div>
                {waiting && (
                  <div className="buttons">
                    {left <= 0 ? (
                      <button disabled={busy || !address} onClick={() => finish(payment, onRelease)}>
                        Collect it now
                      </button>
                    ) : !payment.confirmable ? (
                      <p>This payment cannot be confirmed early. Come back when the wait is over.</p>
                    ) : !address ? (
                      <p>Connect your wallet to confirm.</p>
                    ) : address !== payment.to ? (
                      <p>
                        This payment is for a different address than the one you connected. Connect the wallet shown
                        above. Trying this alone? Open the link in a private window.
                      </p>
                    ) : (
                      <button disabled={busy} onClick={() => finish(payment, onConfirm)}>
                        Confirm
                      </button>
                    )}
                  </div>
                )}
              </li>
            </ul>
          )}
        </Chamber>
      </section>
    </div>
  )
}
