import { useState } from 'react'
import type { Waiting } from '../airlock'
import { formatAmount, formatClock, formatWait } from '../format'
import { prefersReducedMotion, useNow } from '../hooks'
import { paymentLink } from '../path'
import { AddressText } from './AddressText'
import { Chamber, Ring, type Exit } from './Chamber'

const EXIT_MS = 1100

interface Props {
  payments: Waiting[]
  names: Record<string, string>
  busy: boolean
  /** Both resolve to true when the network accepted the action. */
  onCancel: (p: Waiting) => Promise<boolean>
  onRelease: (p: Waiting) => Promise<boolean>
  /** Called once the payment has visibly left through its door. */
  onSettled: () => Promise<void>
}

export function WaitingChamber({ payments, names, busy, onCancel, onRelease, onSettled }: Props) {
  const now = useNow()
  const [leaving, setLeaving] = useState<{ id: bigint; exit: Exit } | null>(null)
  const [copied, setCopied] = useState<bigint | null>(null)

  const finish = async (p: Waiting, exit: Exit, action: (p: Waiting) => Promise<boolean>) => {
    if (await action(p)) {
      setLeaving({ id: p.id, exit })
      if (!prefersReducedMotion()) await new Promise((done) => setTimeout(done, EXIT_MS))
    }
    await onSettled()
    setLeaving(null)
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
      <h1>In the airlock</h1>
      <Chamber open={open}>
        {payments.length === 0 && (
          <p className="empty">Empty. Payments that have to wait show up here, and you can cancel them.</p>
        )}
        <ul>
          {payments.map((p) => {
            const left = Number(p.release_at) - now
            const over = left <= 0
            const state = leaving?.id === p.id ? leaving.exit : ''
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
                <div className="buttons">
                  <button className="stop" disabled={busy} onClick={() => finish(p, 'cancelled', onCancel)}>
                    Cancel payment
                  </button>
                  {over ? (
                    <button className="second" disabled={busy} onClick={() => finish(p, 'released', onRelease)}>
                      Release it now
                    </button>
                  ) : (
                    p.confirmable && (
                      <button className="second" onClick={() => copy(p)}>
                        {copied === p.id ? 'Link copied' : 'Copy link for receiver'}
                      </button>
                    )
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Chamber>
    </section>
  )
}
