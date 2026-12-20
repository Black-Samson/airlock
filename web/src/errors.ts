/** Contract error numbers (see `Error` in contracts/airlock/src/lib.rs) in plain words. */
const CONTRACT_ERRORS: Record<number, string> = {
  1: 'Airlock is already turned on for this account.',
  2: 'Turn on Airlock for this account first.',
  3: 'Those protection settings are not allowed. Your guardian must be someone else.',
  4: 'That payment could not be found.',
  5: 'This payment already left or was cancelled: the watcher may have released it.',
  6: 'The wait isn’t over yet.',
  7: 'Only the sender or their guardian can do this.',
  9: 'That change is no longer waiting. It was stopped or already applied.',
  10: 'You have too many payments waiting. Cancel or release one first.',
  11: 'Enter an amount above 0.',
  14: 'This payment cannot be confirmed early. It will go through when the wait is over.',
  15: 'The sender’s daily limit for confirming is used up. This payment can still go through after its wait.',
  16: 'You have 50 contacts, which is the limit. Remove one first.',
  12: 'That is your own address. Enter the address of the person you are paying.',
}

/** XLM token errors (Stellar asset contract), which reuse some of Airlock's numbers. */
const TOKEN_ERRORS: Record<number, string> = {
  10: 'Not enough test money.',
  13: 'The receiver’s account cannot hold this money.',
}
const NOT_ENOUGH = TOKEN_ERRORS[10]

/** A contract refused the call. `token` is true when the XLM token refused it, not Airlock. */
export class ContractFailure extends Error {
  constructor(
    message: string,
    readonly code: number | null,
    readonly token: boolean,
  ) {
    super(message)
  }
}

/** Reads which contract refused, and with which number, from a failed simulation. */
export function contractFailure(error: string, events: unknown[], airlockId: string): ContractFailure {
  const code = /Error\(Contract, #(\d+)\)/.exec(error)
  // The first "error" event names the contract where it started; Airlock only passes the token's error on.
  const first = events
    .map((e) => (e as { event?: { contract_id?: string | null; body?: { v0?: { topics?: { symbol?: string }[] } } } }).event)
    .find((e) => e?.contract_id && e.body?.v0?.topics?.[0]?.symbol === 'error')
  return new ContractFailure(error, code ? Number(code[1]) : null, Boolean(first && first.contract_id !== airlockId))
}

/** Tells everything on screen to read its data again, because an action failed. */
export const failures = new EventTarget()

const messageOf = (e: unknown): string =>
  e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)

export function explainError(e: unknown): string {
  const msg = messageOf(e)
  if (e instanceof ContractFailure && e.token) {
    return (e.code !== null && TOKEN_ERRORS[e.code]) || 'The XLM token refused this payment.'
  }
  // The token contract has its own error numbers, so look at balance problems first.
  if (/balance|insufficient|underfunded/i.test(msg)) return NOT_ENOUGH
  if (/declined|rejected|denied/i.test(msg)) return 'You closed the wallet without signing, so nothing was sent.'
  if (/account not found/i.test(msg)) return 'This account has no test XLM yet. Press "Get free test XLM" first.'
  const code = /Error\(Contract, #(\d+)\)/.exec(msg)
  if (code && CONTRACT_ERRORS[Number(code[1])]) return CONTRACT_ERRORS[Number(code[1])]
  if (/failed to fetch|network ?error/i.test(msg)) return 'Could not reach the Stellar network. Check your internet connection and try again.'
  console.error(e)
  return 'That did not work, and the network did not say why. Your waiting payments are up to date below: check them before you try again.'
}
