import type { Account, AirlockApi, Waiting } from '../airlock'
import { formatAmount } from '../format'
import { SendForm } from './SendForm'
import { TurnOn } from './TurnOn'
import { WaitingChamber } from './WaitingChamber'

interface Props {
  me: string
  api: AirlockApi
  account: Account | null
  balance: bigint
  waiting: Waiting[]
  busy: boolean
  run: (label: string, done: string, action: () => Promise<string | void>) => Promise<boolean>
  refresh: () => Promise<void>
}

export function OwnerPage({ me, api, account, balance, waiting, busy, run, refresh }: Props) {
  if (!account) {
    return (
      <TurnOn
        me={me}
        busy={busy}
        onTurnOn={async (rules, guardian) => {
          await run('Turning on Airlock…', 'Airlock is on.', () => api.setup(rules, guardian))
          await refresh()
        }}
      />
    )
  }

  const chamber = (
    <WaitingChamber
      key="chamber"
      payments={waiting}
      confirmLimit={account.rules.confirm_limit}
      busy={busy}
      onSettled={refresh}
      onCancel={(p) =>
        run('Cancelling…', `Cancelled. ${formatAmount(p.amount)} XLM is back in your account.`, () => api.cancel(p.id))
      }
      onRelease={(p) =>
        run('Releasing…', `Released. ${formatAmount(p.amount)} XLM has gone to the receiver.`, () => api.release(p.id))
      }
    />
  )
  const form = (
    <SendForm
      key="form"
      me={me}
      balance={balance}
      rules={account.rules}
      busy={busy}
      quote={api.quote}
      onSend={async (to, amount, wait) => {
        const sent = await run(
          'Sending…',
          wait > 0
            ? `${formatAmount(amount)} XLM is in the airlock.`
            : `${formatAmount(amount)} XLM has been paid to your trusted contact.`,
          () => api.send(to, amount),
        )
        void refresh() // do not wait: the form must clear now, not while the next payment is being typed
        return sent
      }}
    />
  )
  // On a phone the columns stack, and cancelling is more urgent than sending.
  return <div className="split owner">{waiting.length > 0 ? [chamber, form] : [form, chamber]}</div>
}
