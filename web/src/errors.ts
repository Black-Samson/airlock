/** Contract error numbers (see `Error` in contracts/airlock/src/lib.rs) in plain words. */
const CONTRACT_ERRORS: Record<number, string> = {
  1: 'Airlock is already turned on for this account.',
  2: 'Turn on Airlock for this account first.',
  3: 'Those protection settings are not allowed. Your guardian must be someone else.',
  4: 'That payment could not be found.',
  5: 'That payment has already gone through or been cancelled.',
  6: 'The wait is not over yet. Try again in a few seconds.',
  7: 'Only the owner or their guardian can do that.',
  9: 'That change is no longer waiting. It was stopped or already applied.',
  10: 'You have 50 payments waiting, which is the limit. Cancel or release one first.',
  11: 'Enter an amount above 0.',
  14: 'This payment cannot be confirmed early. It will go through when the wait is over.',
  15: 'The sender’s daily limit for confirming is used up. This payment can still go through after its wait.',
  16: 'You have 50 contacts, which is the limit. Remove one first.',
  12: 'That is your own address. Enter the address of the person you are paying.',
}

const messageOf = (e: unknown): string =>
  e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)

export function explainError(e: unknown): string {
  const msg = messageOf(e)
  // The token contract has its own error numbers, so look at balance problems first.
  if (/balance|insufficient|underfunded/i.test(msg)) return 'There is not enough XLM in this account for that.'
  if (/declined|rejected|denied/i.test(msg)) return 'You closed the wallet without signing, so nothing was sent.'
  if (/account not found/i.test(msg)) return 'This account has no test XLM yet. Press "Get free test XLM" first.'
  const code = /Error\(Contract, #(\d+)\)/.exec(msg)
  if (code && CONTRACT_ERRORS[Number(code[1])]) return CONTRACT_ERRORS[Number(code[1])]
  if (/failed to fetch|network ?error/i.test(msg)) return 'Could not reach the Stellar network. Check your internet connection and try again.'
  console.error(e)
  return 'That did not work. Check your waiting payments before you try again.'
}
