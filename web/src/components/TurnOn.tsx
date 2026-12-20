import { StrKey } from '@stellar/stellar-sdk'
import { useState, type FormEvent } from 'react'
import type { Rules } from '../airlock'
import { cleanAddress, formatWait } from '../format'

const DAY = 86_400n
const XLM = 10_000_000n
const SMALL_LIMIT = 100n
/** All new addresses together can confirm this much in 24 hours. */
const CONFIRM_TOTAL = 200n

const WAITS = [
  { seconds: 120n, note: 'For trying Airlock out' },
  { seconds: 600n, note: 'Enough to notice a mistake' },
  { seconds: 3_600n, note: 'Time to call someone and check' },
  { seconds: DAY, note: 'The longest pause' },
]

interface Props {
  me: string
  busy: boolean
  onTurnOn: (rules: Rules, guardian?: string) => void
}

export function TurnOn({ me, busy, onTurnOn }: Props) {
  const [wait, setWait] = useState(600n)
  const [confirm, setConfirm] = useState(true)
  const [guardian, setGuardian] = useState('')
  const [error, setError] = useState('')
  const waitText = formatWait(Number(wait))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const address = cleanAddress(guardian)
    if (address && !StrKey.isValidEd25519PublicKey(address)) {
      return setError('This is not a full Stellar address. It should start with G and have 56 characters.')
    }
    if (address === me) return setError('Your guardian has to be someone else, not your own address.')
    setError('')
    const limit = SMALL_LIMIT * XLM
    onTurnOn(
      {
        contact_limit: limit,
        small_limit: limit,
        small_delay: wait,
        large_delay: DAY,
        confirm_limit: confirm ? limit : 0n,
        confirm_total: confirm ? CONFIRM_TOTAL * XLM : 0n,
      },
      address || undefined,
    )
  }

  return (
    <div className="split">
      <section>
        <h1>Turn on Airlock</h1>
        <form onSubmit={submit} noValidate>
          <fieldset>
            <legend>How long should a payment to a new address wait?</legend>
            <div className="choices">
              {WAITS.map((w) => (
                <label className="choice" key={w.note}>
                  <input type="radio" name="wait" checked={wait === w.seconds} onChange={() => setWait(w.seconds)} />
                  <span>
                    <strong>{formatWait(Number(w.seconds))}</strong>
                    <span className="hint">{w.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="choice">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
            <span>
              <strong>Let the receiver confirm to skip the wait</strong>
              <span className="hint">
                In 24 hours, up to {SMALL_LIMIT.toString()} XLM per person and {CONFIRM_TOTAL.toString()} XLM for all new
                addresses. This catches wrong addresses, but a scammer could confirm too.
              </span>
            </span>
          </label>

          <div className="field">
            <label htmlFor="guardian">Guardian’s address (optional)</label>
            <p className="hint" id="guardian-hint">
              Someone you trust. They can cancel or approve your waiting payments, but never take the money.
            </p>
            <input
              id="guardian"
              value={guardian}
              onChange={(e) => setGuardian(e.target.value)}
              aria-describedby={error ? 'guardian-error guardian-hint' : 'guardian-hint'}
              aria-invalid={error !== ''}
              autoComplete="off"
              spellCheck={false}
            />
            {error && (
              <p className="field-error" id="guardian-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <button disabled={busy}>Turn on Airlock</button>
        </form>
      </section>

      <aside className="summary" aria-label="What these settings do">
        <h2>Your payments will go like this</h2>
        <dl>
          <div>
            <dt>Trusted contact, up to {SMALL_LIMIT.toString()} XLM</dt>
            <dd>Instant</dd>
          </div>
          <div>
            <dt>New address, up to {SMALL_LIMIT.toString()} XLM</dt>
            <dd>{confirm ? `${waitText}, or until the receiver confirms` : waitText}</dd>
          </div>
          <div>
            <dt>Anything above {SMALL_LIMIT.toString()} XLM</dt>
            <dd>24 hours</dd>
          </div>
        </dl>
        <p>Making this protection weaker later takes 24 hours, so nobody can rush you into it.</p>
      </aside>
    </div>
  )
}
