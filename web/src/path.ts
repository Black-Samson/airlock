import { formatWait } from './format'

/** What the contract says about a payment before it is sent. */
export interface Quote {
  wait: number
  contact: boolean
}

export const canConfirm = (p: { amount: bigint; held: boolean }, confirmLimit: bigint) =>
  !p.held && p.amount <= confirmLimit

/** Which way a payment will go, in plain words. */
export function describePath(quote: Quote, amount: bigint, rules: { confirm_limit: bigint; small_limit: bigint }) {
  if (quote.wait === 0) return { title: 'Instant (contact)', detail: 'It goes through at once, so you cannot cancel it.' }
  const title = `Waiting ${formatWait(quote.wait)}`
  const cancel = 'You can cancel until it leaves.'
  if (amount <= rules.confirm_limit) {
    return { title: `${title} — ask the receiver to confirm to skip the wait`, detail: 'You can cancel until they confirm or the wait ends.' }
  }
  if (quote.contact) return { title: `${title} — above your limit for trusted contacts`, detail: cancel }
  if (amount > rules.small_limit) return { title: `${title} — big payment to a new address`, detail: cancel }
  return { title: `${title} — new address`, detail: cancel }
}

export const paymentLink = (id: bigint) => `${location.origin}${location.pathname}#/receive/${id}`

/** Accepts a whole payment link or just its number. */
export function parsePaymentLink(text: string): bigint | null {
  const match = /^(?:\S*#\/receive\/)?(\d{1,18})$/.exec(text.trim())
  return match ? BigInt(match[1]) : null
}
