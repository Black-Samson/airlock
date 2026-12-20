import { useState } from 'react'
import type { Waiting } from '../airlock'
import { formatAmount, formatClock, formatWait } from '../format'
import { prefersReducedMotion, useNow } from '../hooks'
import { paymentLink } from '../path'
import { AddressText } from './AddressText'
import { Chamber, Ring, type Exit } from './Chamber'

const EXIT_MS = 1100

interface Props {
  role: 'owner' | 'guardian'
  payments: Waiting[]
  names?: Record<string, string>
  busy: boolean
  /** Both resolve to true when the network accepted the action. */
  onCancel: (p: Waiting) => Promise<boolean>
  onRelease: (p: Waiting) => Promise<boolean>
  /** Panic button: cancels every waiting payment. */
  onCancelAll: () => Promise<boolean>
  /** Guardian only: lets a payment through at once. */
  onApprove?: (p: Waiting) => Promise<boolean>
  /** Called once the payment has visibly left through its door. */
  onSettled: () => Promise<void>
}

export function WaitingChamber({
  role,
  payments,
  names = {},
  busy,
  onCancel,
  onRelease,
  onCancelAll,
  onApprove,
  onSettled,
}: Props) {
  const now = useNow()
  const [leaving, setLeaving] = useState<{ id: bigint | 'all'; exit: Exit } | null>(null)
  const [approving, setApproving] = useState<bigint | null>(null)
  const [copied, setCopied] = useState<bigint | null>(null)

  const finish = async (id: bigint | 'all', exit: Exit, action: () => Promise<boolean>) => {
    if (await action()) {
      setLeaving({ id, exit })
      if (!prefersReducedMotion()) await new Promise((done) => setTimeout(done, EXIT_MS))
    }
    await onSettled()
    setLeaving(null)
    setApproving(null)
  }

  const copy = async (p: Waiting) => {
    try {
      await navigator.clipboard.writeText(paymentLink(p.id))
      setCopied(p.id)
    } catch {
      prompt('Copy this link and send it to the receiver:', paymentLink(p.id))
    }
  }

  const open = leaving ? (leaving.exit === 'cancelled' ? 'inner' : 'outer') : undefined
  return (
    <section className="waiting-side">
      <h1>{role === 'owner' ? 'In the airlock' : 'Waiting payments'}</h1>
      {payments.length > 0 && (
        <div className="panic">
          <p>
            <strong>Something wrong?</strong> Stop everything. All the money goes back to {role === 'owner' ? 'you' : 'the owner'}.
          </p>
          <button className="stop" disabled={busy} onClick={() => finish('all', 'cancelled', onCancelAll)}>
            {payments.length === 1 ? 'Cancel everything' : `Cancel all ${payments.length} payments`}
          </button>
        </div>
      )}
      <Chamber open={open} sides={[role === 'owner' ? 'You' : 'Owner', 'Receiver']}>
        {payments.length === 0 && (
          <p className="empty">{role === 'owner'
              ? 'Empty. Payments that have to wait show up here, and you can cancel them.'
              : 'Nothing is waiting. New payments show up here by themselves.'}</p>
        )}
        <ul>
          {payments.map((p) => {
            const left = Number(p.release_at) - now
            const over = left <= 0
            const state = leaving && (leaving.id === 'all' || leaving.id === p.id) ? leaving.exit : ''
            return (
              <li key={p.id.toString()} className={state}>
                <Ring left={left / Number(p.release_at - p.created_at)}>
                  <strong className="clock">{over ? 'Ready' : formatClock(left)}</strong>
                </Ring>
                <div className="item">
                  <p className="amount">{formatAmount(p.amount)} XLM</p>
                  <p>{over ? 'The wait is over. It can be released.' : `Can leave in ${formatWait(left)}`}</p>
                  {p.held && !over && <p>Something looked unusual, so the receiver cannot skip this wait.</p>}
                  {names[p.to] && <p className="name">{names[p.to]}</p>}
                  <AddressText address={p.to} />
                </div>
                {approving === p.id && onApprove ? (
                  <div className="buttons">
                    <p>
                      Let {formatAmount(p.amount)} XLM go now? It cannot be taken back. Talk to the owner first, in person
                      or by phone.
                    </p>
                    <button disabled={busy} onClick={() => finish(p.id, 'released', () => onApprove(p))}>
                      Yes, let it go
                    </button>
                    <button className="second" autoFocus onClick={() => setApproving(null)}>
                      Keep it waiting
                    </button>
                  </div>
                ) : (
                  <div className="buttons">
                    <button className="stop" disabled={busy} onClick={() => finish(p.id, 'cancelled', () => onCancel(p))}>
                      Cancel payment
                    </button>
                    {over && (
                      <button className="second" disabled={busy} onClick={() => finish(p.id, 'released', () => onRelease(p))}>
                        Release it now
                      </button>
                    )}
                    {!over && onApprove && (
                      <button className="second" disabled={busy} onClick={() => setApproving(p.id)}>
                        Approve
                      </button>
                    )}
                    {!over && role === 'owner' && p.confirmable && (
                      <button className="second" onClick={() => copy(p)}>
                        {copied === p.id ? 'Link copied' : 'Copy link for receiver'}
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Chamber>
    </section>
  )
}
