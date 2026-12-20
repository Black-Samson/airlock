import { useEffect, useState } from 'react'
import { explainError } from '../errors'
import { pushIsOn, pushSupported, renewPush, turnOffPush, turnOnPush } from '../push'
import { WalletError } from '../wallet'

const explain = (e: unknown) => (e instanceof WalletError ? e.message : explainError(e))

/** Turns alerts in this browser on or off. They also arrive when the site is closed. */
export function PushAlerts({ owner }: { owner: string }) {
  const [on, setOn] = useState(() => pushIsOn(owner))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    setOn(pushIsOn(owner))
    renewPush(owner).catch((e) => setProblem(`Alerts may not arrive. ${explain(e)}`))
  }, [owner])

  if (!pushSupported()) {
    return (
      <p className="hint">
        This browser cannot show alerts. On an iPhone or iPad, first add Airlock to your Home Screen (Share, then Add to
        Home Screen) and open it from there.
      </p>
    )
  }

  const toggle = async () => {
    setBusy(true)
    setProblem('')
    try {
      await (on ? turnOffPush(owner) : turnOnPush(owner))
      setOn(!on)
    } catch (e) {
      setProblem(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="alerts">
      <p>
        {on
          ? 'Alerts are on for this device, also when Airlock is closed.'
          : 'Get an alert on this device when a payment is waiting, also when Airlock is closed.'}
      </p>
      <button className={on ? 'quiet' : ''} disabled={busy} onClick={toggle}>
        {busy ? 'One moment…' : on ? 'Turn off alerts' : 'Turn on alerts'}
      </button>
      <div aria-live="polite">{problem && <p className="field-error">{problem}</p>}</div>
    </div>
  )
}
