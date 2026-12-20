import { formatAmount, formatWait } from './format'

/** What the contract says about a payment before it is sent. */
export interface Quote {
  wait: number
  contact: boolean
  /** How much this receiver can still confirm today. */
  confirmLeft: bigint
}

export const canConfirm = (p: { amount: bigint; held: boolean }, confirmLeft: bigint) =>
  !p.held && p.amount <= confirmLeft

/** Which way a payment will go, in plain words. `hold` is the wait the risk check asks for, or 0. */
export function describePath(
  quote: Quote,
  amount: bigint,
  rules: { confirm_limit: bigint; confirm_total: bigint; small_limit: bigint },
  hold = 0,
) {
  if (quote.wait === 0) return { title: 'Instant (contact)', detail: 'It goes through at once, so you cannot cancel it.' }
  if (hold > 0) {
    return {
      title: `Waiting ${formatWait(Math.max(hold, quote.wait))} — something looks unusual`,
      detail: 'You can cancel until it leaves. The receiver cannot skip this wait.',
    }
  }
  const title = `Waiting ${formatWait(quote.wait)}`
  const cancel = 'You can cancel until it leaves.'
  if (amount <= quote.confirmLeft) {
    return { title: `${title} — ask the receiver to confirm to skip the wait`, detail: 'You can cancel until they confirm or the wait ends.' }
  }
  if (amount <= rules.confirm_limit) {
    return {
      title: `${title} — confirming is used up for today`,
      detail: `In 24 hours, confirmed payments can add up to ${formatAmount(rules.confirm_limit)} XLM per person and ${formatAmount(rules.confirm_total)} XLM for all new addresses. ${cancel}`,
    }
  }
  if (quote.contact) return { title: `${title} — above your limit for trusted contacts`, detail: cancel }
  if (amount > rules.small_limit) return { title: `${title} — big payment to a new address`, detail: cancel }
  return { title: `${title} — new address`, detail: cancel }
}

export const guardianLink = (owner: string) => `${location.origin}${location.pathname}#/guardian/${owner}`

export type GuardianAction = 'cancel' | 'approve'
/** A payment the guardian came to cancel or approve, from a button in an alert. */
export interface GuardianTarget {
  id: bigint
  action: GuardianAction
}

/** The part after "#": the guardian page, optionally aimed at one payment. */
export const guardianPath = (owner: string, target?: { id: number | bigint; action: GuardianAction }) =>
  `/guardian/${owner}${target ? `/${target.id}/${target.action}` : ''}`

const GUARDIAN_LINK = /^(?:\S*#\/guardian\/)?(G[A-Z2-7]{55})(?:\/(\d{1,18})\/(cancel|approve))?$/

/** Accepts a whole guardian link or just the owner's address. */
export function parseGuardianLink(text: string): string | null {
  return GUARDIAN_LINK.exec(text.replace(/\s+/g, ''))?.[1] ?? null
}

/** The payment and action in a guardian link from an alert, if any. */
export function parseGuardianTarget(text: string): GuardianTarget | null {
  const match = GUARDIAN_LINK.exec(text.replace(/\s+/g, ''))
  return match?.[2] ? { id: BigInt(match[2]), action: match[3] as GuardianAction } : null
}

export const paymentLink = (id: bigint) => `${location.origin}${location.pathname}#/receive/${id}`

/** Accepts a whole payment link or just its number. */
export function parsePaymentLink(text: string): bigint | null {
  const match = /^(?:\S*#\/receive\/)?(\d{1,18})$/.exec(text.replace(/\s+/g, ''))
  return match ? BigInt(match[1]) : null
}
