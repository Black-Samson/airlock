import { formatAmount, formatWait } from './format'

/** How long a payment is held when something looks wrong. The receiver cannot skip it. */
export const HOLD_SECONDS = 86_400
const NEW_ACCOUNT_SECONDS = 7 * 86_400
/** "Far above usual": this many times the middle payment, and above every earlier one. */
const UNUSUAL_TIMES = 5n
const MIN_PAYMENTS_TO_COMPARE = 3

export interface Sign {
  /** block: cannot be sent. hold: waits 24 hours. note: good to know, changes nothing. */
  level: 'block' | 'hold' | 'note'
  title: string
  why: string
  /** For a look-alike: the address it imitates. */
  imitates?: string
}

export interface Facts {
  to: string
  amount: bigint
  now: number
  /** When the receiver's account was first used; null if never. */
  firstUsed: number | null
  /** Earlier payments that were not cancelled. */
  payments: { to: string; amount: bigint }[]
  /** Addresses the user knows: contacts and their own. */
  known: string[]
}

/**
 * Scammers make addresses whose start or end matches one you use, because
 * people only check the ends. By chance this happens about once in a million.
 */
export function findLookAlike(to: string, known: string[]): string | null {
  if (known.includes(to)) return null
  const same = (a: string, b: string) => {
    let start = 0
    while (start < a.length && a[start] === b[start]) start++
    let end = 0
    while (end < a.length && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
    return start >= 5 || end >= 4 || (start >= 3 && end >= 3)
  }
  return known.find((k) => same(to, k)) ?? null
}

export const lookAlikeSign = (imitates: string): Sign => ({
  level: 'block',
  title: 'Stop: this address imitates one you know',
  why: 'The start or the end matches, but the rest is different. Scammers do this so you copy the wrong one. Get the address again from the person you are paying.',
  imitates,
})

export function assessRisk({ to, amount, now, firstUsed, payments, known }: Facts): Sign[] {
  const paidBefore = payments.some((p) => p.to === to)
  const imitates = findLookAlike(to, [...known, ...payments.map((p) => p.to)])
  if (imitates) return [lookAlikeSign(imitates)]

  const signs: Sign[] = []
  if (firstUsed === null) {
    signs.push({
      level: 'hold',
      title: 'This address has never been used',
      why: 'Nobody has ever sent or received anything with it. Ask the receiver to read it out to you.',
    })
  } else if (!paidBefore && now - firstUsed < NEW_ACCOUNT_SECONDS) {
    signs.push({
      level: 'note',
      title: `This account is only ${formatWait(Math.max(60, now - firstUsed))} old`,
      why: 'That is normal for someone new to Stellar, but scammers also use new accounts. Be sure you know who this is.',
    })
  }

  if (payments.length >= MIN_PAYMENTS_TO_COMPARE) {
    const sorted = payments.map((p) => p.amount).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    const usual = sorted[Math.floor((sorted.length - 1) / 2)]
    const most = sorted[sorted.length - 1]
    if (amount > usual * UNUSUAL_TIMES && amount > most) {
      signs.push({
        level: 'hold',
        title: 'This is much more than you usually send',
        why: `You usually send about ${formatAmount(usual)} XLM, and never more than ${formatAmount(most)} XLM. If someone is rushing you, stop and call a person you trust.`,
      })
    }
  }
  return signs
}

/** When the checks cannot run, the payment is held instead of waved through. */
export const CHECK_FAILED: Sign = {
  level: 'hold',
  title: 'We could not check this address',
  why: 'The service that knows its history did not answer. To be safe, the payment waits longer. You can also try again later.',
}

export const holdSeconds = (signs: Sign[]) => (signs.some((s) => s.level === 'hold') ? HOLD_SECONDS : 0)
export const isBlocked = (signs: Sign[]) => signs.some((s) => s.level === 'block')
