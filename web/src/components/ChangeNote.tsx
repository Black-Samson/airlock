import type { Account, PendingChange } from '../airlock'
import { formatWait } from '../format'
import { useNow } from '../hooks'
import { Differences } from './Differences'

interface Props {
  me: string
  account: Account
  change: PendingChange
  busy: boolean
  onApply: () => void
  onDrop: () => void
}

/** The owner's own waiting change. Nothing applies it for them: that takes their own press, after 24 hours. */
export function ChangeNote({ me, account, change, busy, onApply, onDrop }: Props) {
  const left = Number(change.effective_at) - useNow()
  const ready = left <= 0
  return (
    <section className="check change" aria-labelledby="change-title">
      <h2 id="change-title">{ready ? 'You can now make your protection weaker' : 'A weaker setting is waiting'}</h2>
      <Differences account={account} change={change} me={me} />
      {ready ? (
        <p>
          <strong>Is someone telling you to do this, on the phone or in a message? Then stop.</strong> Scammers ask
          people to turn off their protection. A real bank never does. If you are not sure, keep your protection and
          call someone you trust.
        </p>
      ) : (
        <p>
          You can apply it in {formatWait(left)}. Nothing changes until you press the button yourself.
          {account.guardian && ' Your guardian can stop it.'}
        </p>
      )}
      <div className="buttons">
        <button disabled={busy} onClick={onDrop}>
          Keep my protection as it is
        </button>
        {ready && (
          <button className="quiet" disabled={busy} onClick={onApply}>
            Apply this change
          </button>
        )}
      </div>
    </section>
  )
}
