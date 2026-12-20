import type { Account, PendingChange, Rules } from './airlock'
import { formatAmount, formatWait } from './format'

const LABELS: [keyof Rules, string, (v: bigint) => string][] = [
  ['small_delay', 'Wait for a new address', (v) => formatWait(Number(v))],
  ['large_delay', 'Wait for a big payment', (v) => formatWait(Number(v))],
  ['small_limit', 'A payment counts as big above', (v) => `${formatAmount(v)} XLM`],
  ['contact_limit', 'Instant to a trusted contact, up to', (v) => `${formatAmount(v)} XLM`],
  ['confirm_limit', 'One receiver can confirm per day', (v) => `${formatAmount(v)} XLM`],
  ['confirm_total', 'All new addresses can confirm per day', (v) => `${formatAmount(v)} XLM`],
]

export interface Difference {
  what: string
  from: string
  to: string
}

/** What a waiting change would do, in plain words. */
export function describeChange(now: Account, next: PendingChange): Difference[] {
  const list = LABELS.filter(([key]) => now.rules[key] !== next.rules[key]).map(([key, what, show]) => ({
    what,
    from: show(now.rules[key]),
    to: show(next.rules[key]),
  }))
  const before = now.guardian ?? null
  const after = next.guardian ?? null
  if (before !== after) list.unshift({ what: 'Guardian', from: before ?? 'nobody', to: after ?? 'nobody' })
  return list
}
