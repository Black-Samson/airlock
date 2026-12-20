import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { findProtection, type AirlockApi, type Protection } from '../airlock'
import { TELEGRAM_BOT, WATCHER_URL } from '../config'
import { explainError, failures } from '../errors'
import { formatAmount, formatWait } from '../format'
import { useNow } from '../hooks'
import { guardianPath, parseGuardianLink, type GuardianTarget } from '../path'
import { AddressText } from './AddressText'
import { ConnectButtons } from './ConnectButtons'
import { ContactList } from './ContactList'
import { Differences } from './Differences'
import { PushAlerts } from './PushAlerts'
import { WaitingChamber } from './WaitingChamber'

const REMEMBER = 'airlock.guarding'

interface Props {
  /** The owner from the page address, if there is one. */
  owner: string | null
  /** A payment to cancel or approve, from a button in an alert. */
  target: GuardianTarget | null
  me: string | null
  api: AirlockApi | null
  busy: boolean
  run: (label: string, done: string, action: () => Promise<string | void>) => Promise<boolean>
  onExtension: () => void
  onPractice: () => void
}

export function GuardianPage({ owner, target, me, api, busy, run, onExtension, onPractice }: Props) {
  const now = useNow()
  const [text, setText] = useState(owner ?? localStorage.getItem(REMEMBER) ?? '')
  const [error, setError] = useState('')
  const [data, setData] = useState<Protection | null>(null)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async () => {
    if (!owner) return
    try {
      setData(await findProtection(owner))
      setLoadError('')
    } catch (e) {
      setLoadError(explainError(e))
    }
  }, [owner])

  useEffect(() => {
    load()
    const timer = setInterval(load, 10_000)
    failures.addEventListener('failed', load)
    return () => {
      clearInterval(timer)
      failures.removeEventListener('failed', load)
    }
  }, [load])

  const isGuardian = Boolean(me && data?.account?.guardian === me)
  useEffect(() => {
    if (isGuardian && owner) localStorage.setItem(REMEMBER, owner)
  }, [isGuardian, owner])

  const open = (e: FormEvent) => {
    e.preventDefault()
    const address = parseGuardianLink(text)
    if (!address)
      return setError('This is not a guardian link or a Stellar address. Ask the person you protect to send it again.')
    setError('')
    location.hash = `#${guardianPath(address)}`
  }

  if (!owner || !data?.account || !isGuardian || !api) {
    return (
      <div className="split">
        <section>
          <h1>Protect someone</h1>
          <p>As a guardian you can stop a payment before it leaves, or approve it. You can never take the money.</p>
          <form onSubmit={open} noValidate>
            <div className="field">
              <label htmlFor="owner">Guardian link, or the address of the person you protect</label>
              <input
                id="owner"
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-invalid={error !== ''}
                aria-describedby={error ? 'owner-error' : undefined}
                autoComplete="off"
                spellCheck={false}
              />
              {error && (
                <p className="field-error" id="owner-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <button className={owner ? 'second' : ''}>Open</button>
          </form>
        </section>
        <section aria-live="polite">
          {owner && !data && <p>{loadError || 'Looking up their payments…'}</p>}
          {data && !data.account && <p className="notice bad">Airlock is not turned on for this address.</p>}
          {data?.account && me && !isGuardian && (
            <div className="notice bad">
              <p>You are not the guardian of this account. The address you connected is:</p>
              <AddressText address={me} />
              <p>Connect the wallet that was chosen as guardian, or ask the owner to add this address.</p>
            </div>
          )}
          {!me && (
            <>
              <h2 className="list-title">Connect your own wallet</h2>
              <ConnectButtons busy={busy} onExtension={onExtension} onPractice={onPractice} />
            </>
          )}
          {me && !owner && (
            <>
              <h2 className="list-title">Your address</h2>
              <p>Give this to the person you protect, so they can add you as their guardian.</p>
              <AddressText address={me} />
            </>
          )}
        </section>
      </div>
    )
  }

  const { account, change } = data
  const untilChange = change ? Number(change.effective_at) - now : 0
  return (
    <>
      {change && (
        <section className="check change">
          <p className="path">They want to change their protection</p>
          <p>
            {untilChange > 0
              ? `They can apply it in ${formatWait(untilChange)}, unless you stop it.`
              : 'They can apply it now, unless you stop it.'}{' '}
            If they did not ask for this themselves, stop it and call them.
          </p>
          <Differences account={account!} change={change} me={me} />
          <button
            className="stop"
            disabled={busy}
            onClick={async () => {
              await run('Stopping the change…', 'Stopped. Their protection stays as it was.', () =>
                api.vetoChange(owner),
              )
              await load()
            }}
          >
            Stop this change
          </button>
        </section>
      )}
      {target && !data.waiting.some((p) => p.id === target.id) && (
        <p className="notice change">
          Payment {target.id.toString()} is no longer waiting: it has already gone through or been cancelled.
        </p>
      )}
      <div className="split owner">
        <WaitingChamber
          target={target}
          role="guardian"
          payments={data.waiting}
          busy={busy}
          onSettled={load}
          onCancel={(p) =>
            run('Cancelling…', `Cancelled. ${formatAmount(p.amount)} XLM is back with the owner.`, () =>
              api.cancel(p.id),
            )
          }
          onCancelAll={() =>
            run('Cancelling everything…', 'Everything is cancelled. All the money is back with the owner.', () =>
              api.cancelAll(owner),
            )
          }
          onApprove={(p) =>
            run('Approving…', `Approved. ${formatAmount(p.amount)} XLM has gone to the receiver.`, () =>
              api.approve(p.id),
            )
          }
          onRelease={(p) =>
            run('Releasing…', `Released. ${formatAmount(p.amount)} XLM has gone to the receiver.`, () =>
              api.release(p.id),
            )
          }
        />
        <div className="send-side">
          <section>
            <h2>You protect</h2>
            <AddressText address={owner} />
            {WATCHER_URL && <PushAlerts owner={owner} />}
            {TELEGRAM_BOT && (
              <p>
                <a href={`https://t.me/${TELEGRAM_BOT}?start=${owner}`} target="_blank" rel="noreferrer">
                  Get alerts on Telegram
                </a>{' '}
                when a payment is waiting. Press Start there.
              </p>
            )}
          </section>

          <section>
            <h2>Their trusted contacts</h2>
            {data.contacts.length === 0 ? (
              <p>They have no contacts.</p>
            ) : (
              <>
                <p>These people are paid at once, or will be soon. Remove anyone who should not be here.</p>
                <ContactList
                  contacts={data.contacts}
                  busy={busy}
                  onRemove={async (address) => {
                    await run('Removing the contact…', 'Removed. Payments to them wait again.', () =>
                      api.removeContact(address, owner),
                    )
                    await load()
                  }}
                />
              </>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
