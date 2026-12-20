import type { Account, PendingChange } from '../airlock'
import { describeChange } from '../change'

/** What a waiting change would do: each setting, before and after. */
export function Differences({ account, change, me }: { account: Account; change: PendingChange; me: string | null }) {
  const name = (value: string) => (value === me ? 'You' : value)
  return (
    <dl className="differences">
      {describeChange(account, change).map((d) => (
        <div key={d.what}>
          <dt>{d.what}</dt>
          <dd>
            {name(d.from)} <span aria-label="becomes">→</span> {name(d.to)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
