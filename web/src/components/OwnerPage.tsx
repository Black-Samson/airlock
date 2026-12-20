import type { Account, AirlockApi, Contact, PendingChange, Waiting } from '../airlock'
import { formatAmount } from '../format'
import { ChangeNote } from './ChangeNote'
import { GuardianNote } from './GuardianNote'
import { SendForm } from './SendForm'
import { TurnOn } from './TurnOn'
import { WaitingChamber } from './WaitingChamber'

interface Props {
  me: string
  api: AirlockApi
  account: Account | null
  change: PendingChange | null
  balance: bigint
  waiting: Waiting[]
  contacts: Contact[]
  names: Record<string, string>
  busy: boolean
  run: (label: string, done: string, action: () => Promise<string | void>) => Promise<boolean>
  refresh: () => Promise<void>
}

export function OwnerPage({ me, api, account, change, balance, waiting, contacts, names, busy, run, refresh }: Props) {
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
      role="owner"
      payments={waiting}
      names={names}
      busy={busy}
      onSettled={refresh}
      onCancel={(p) =>
        run('Cancelling…', `Cancelled. ${formatAmount(p.amount)} XLM is back in your account.`, () => api.cancel(p.id))
      }
      onCancelAll={() =>
        run('Cancelling everything…', 'Everything is cancelled. All the money is back in your account.', () =>
          api.cancelAll(),
        )
      }
      onRelease={(p) =>
        run('Releasing…', `Released. ${formatAmount(p.amount)} XLM has gone to the receiver.`, () => api.release(p.id))
      }
    />
  )
  const form = (
    <div key="form" className="send-side">
      <SendForm
        me={me}
        balance={balance}
        rules={account.rules}
        busy={busy}
        contacts={contacts}
        names={names}
        check={api.check}
        onSend={async (to, amount, hold, instant) => {
          const sent = await run(
            'Sending…',
            instant
              ? `${formatAmount(amount)} XLM has been paid to your trusted contact.`
              : `${formatAmount(amount)} XLM is in the airlock.`,
            () => api.send(to, amount, hold),
          )
          void refresh() // do not wait: the form must clear now, not while the next payment is being typed
          return sent
        }}
      />
      <GuardianNote
        me={me}
        guardian={account.guardian ?? null}
        busy={busy}
        onAdd={async (guardian) => {
          const ok = await run('Adding your guardian…', 'Your guardian is added. Now send them the link.', () =>
            api.addGuardian(account.rules, guardian),
          )
          await refresh()
          return ok
        }}
      />
    </div>
  )
  // On a phone the columns stack, and cancelling is more urgent than sending.
  return (
    <>
      {change && (
        <ChangeNote
          me={me}
          account={account}
          change={change}
          busy={busy}
          onApply={async () => {
            await run('Applying the change…', 'Applied. Your protection is now weaker.', () => api.applyChange())
            await refresh()
          }}
          onDrop={async () => {
            await run('Dropping the change…', 'Dropped. Your protection stays as it was.', () => api.vetoChange(me))
            await refresh()
          }}
        />
      )}
      <div className="split owner">{waiting.length > 0 ? [chamber, form] : [form, chamber]}</div>
    </>
  )
}
