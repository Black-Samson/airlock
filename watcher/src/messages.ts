import { formatAmount, formatWait } from '../../web/src/format'
import { XLM, type Transfer } from './chain'

const money = (t: Transfer) =>
  t.token === XLM ? `${formatAmount(t.amount)} XLM` : `${formatAmount(t.amount)} of another token (${t.token})`

const inTime = (at: number, now: number) => (at > now ? `in ${formatWait(at - now)}` : 'at any moment')

export const paymentAlert = (t: Transfer, now: number) =>
  [
    `⏳ ${money(t)} is waiting to leave.`,
    `From (the person you protect):\n${t.owner}`,
    `To:\n${t.to}`,
    ...(t.held ? ['⚠️ The risk check found something unusual.'] : []),
    `It goes through ${inTime(Number(t.release_at), now)}, unless you or they cancel it. If you are not sure, call them first.`,
  ].join('\n\n')

export const changeAlert = (owner: string, at: number, now: number) =>
  `🔓 Someone you protect wants to change their protection:\n${owner}\n\nThey can apply it ${inTime(at, now)}. If they did not ask for this themselves, stop it and call them.`

export const reminder = (owner: string, at: number, now: number) =>
  `⏰ This change can be applied ${at > now ? `in ${formatWait(Math.ceil((at - now) / 60) * 60)}` : 'now'}. Veto?\n\n` +
  `Someone you protect wants to change their protection:\n${owner}\n\nIf they did not ask for this themselves, stop it and call them.`

export const contactAlert = (owner: string, contact: string, since: number, now: number) =>
  `👤 Someone you protect added a trusted contact:\n${owner}\n\nNew contact:\n${contact}\n\n` +
  (since > now ? `Payments to them become instant in ${formatWait(since - now)}. ` : 'Payments to them are now instant. ') +
  'If this looks wrong, remove the contact and call them.'

export const HELP =
  'I tell guardians when a payment is waiting, so they can stop it in time.\n\n' +
  'Send me your guardian link, or the address of the person you protect.\n\n' +
  '/list shows who you get alerts for.\n/stop ends all alerts.\n\n' +
  'I never ask for a secret key or recovery phrase. Never send one to anyone.'

export const following = (owner: string, waiting: number) =>
  `✅ You now get alerts for:\n${owner}\n\n` +
  (waiting === 0 ? 'Nothing is waiting right now.' : `Waiting right now: ${waiting} payment${waiting === 1 ? '' : 's'}.`)
