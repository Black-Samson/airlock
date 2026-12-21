/**
 * The narration. Captions are made from `text`, so they always match the spoken words.
 * `say` is only for how the voice should read something (numbers, for example).
 */
export interface Line {
  id: string
  text: string
  say?: string
}

export const VOICE = 'en-GB-RyanNeural'
export const RATE = '-3%'

export const LINES: Line[] = [
  { id: 'scams', text: 'Crypto scams took at least $14 billion in 2025.', say: 'Crypto scams took at least fourteen billion dollars in twenty twenty-five.' },
  { id: 'gone', text: 'Once you send, it’s gone.' },
  { id: 'airlock', text: 'Airlock. Instant for normal payments. A safety pause only when something looks wrong.' },
  { id: 'real', text: 'Everything you’ll see is the real app, on Stellar’s test network, with free test money.' },
  { id: 'practice', text: 'You don’t need a wallet. One tap gives you a practice account.' },
  { id: 'why', text: 'This payment is going to a brand-new address. So Airlock makes it wait, and tells you why.' },
  { id: 'nobody', text: 'Nobody has the money yet.' },
  { id: 'cancel', text: 'Something feels wrong? Cancel, and it comes straight back.' },
  { id: 'ready', text: 'If nobody steps in, the payment can leave when the wait ends.' },
  { id: 'guardian', text: 'A guardian you trust can stop or approve a payment, but can never take the money.' },
  { id: 'link', text: 'Expecting it? The sender shares a link with the receiver.' },
  { id: 'confirm', text: 'If it’s genuine, the receiver confirms, and gets paid at once.' },
  { id: 'telegram', text: 'Guardians get alerts on Telegram, and can cancel from their phone.' },
  { id: 'dark', text: 'Easy to read, in light or dark.' },
  { id: 'stack', text: 'A smart contract, a web app, a Telegram bot and a watcher. All open source.' },
  { id: 'close', text: 'Send like you can take it back.' },
]
