/** 1 XLM = 10,000,000 units. Amounts stay bigint so nothing is rounded. */
const UNIT = 10_000_000n

/** Turns typed text into units. Returns null when it is not a positive amount. */
export function parseAmount(text: string): bigint | null {
  const match = /^(\d{1,12})(?:\.(\d{1,7}))?$/.exec(text.trim())
  if (!match) return null
  const units = BigInt(match[1]) * UNIT + BigInt((match[2] ?? '').padEnd(7, '0'))
  return units > 0n ? units : null
}

export function formatAmount(units: bigint): string {
  const whole = (units / UNIT).toLocaleString('en-US')
  const part = (units % UNIT).toString().padStart(7, '0').replace(/0+$/, '')
  return part ? `${whole}.${part}` : whole
}

/** Rounded down to 2 decimals, for showing a balance. */
export const formatBalance = (units: bigint) => formatAmount(units - (units % (UNIT / 100n)))

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "2 minutes", "1 hour 5 minutes", "40 seconds": the two largest parts. */
export function formatWait(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  const days = s >= 2 * 86400 ? Math.floor(s / 86400) : 0 // "24 hours" is clearer than "1 day"
  const parts: [number, string][] = [
    [days, 'day'],
    [Math.floor((s - days * 86400) / 3600), 'hour'],
    [Math.floor((s % 3600) / 60), 'minute'],
    [s % 60, 'second'],
  ]
  const first = parts.findIndex(([n]) => n > 0)
  if (first < 0) return '0 seconds'
  return parts
    .slice(first, first + 2)
    .filter(([n]) => n > 0)
    .map(([n, word]) => plural(n, word))
    .join(' ')
}

/** Short enough to fit inside a countdown ring: "9:41", "5 h", "2 days". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  if (s >= 2 * 86400) return `${Math.ceil(s / 86400)} days`
  if (s >= 3600) return `${Math.ceil(s / 3600)} h`
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Groups of four are much easier to compare by eye. */
export const addressGroups = (a: string) => a.match(/.{1,4}/g) ?? []

/** What was pasted into an address field, without the spaces and line breaks that copying often adds. */
export const cleanAddress = (text: string) => text.replace(/\s+/g, '')
