import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { Keypair } from '@stellar/stellar-sdk'
import { connectChain, fundIfNew } from './chain'
import { loadState, saveState } from './state'
import { connectTelegram } from './telegram'
import { createWatcher } from './watcher'

const ROUND_MS = 10_000

const { CONTRACT_ID, TELEGRAM_BOT_TOKEN, APP_URL = 'http://localhost:5173', ONLY_OWNERS = '' } = process.env
if (!CONTRACT_ID) {
  console.error('No contract is set. Copy .env.example to .env in the watcher folder.')
  process.exit(1)
}

// One file per contract, because payment numbers start again at 1 in a new one.
const file = fileURLToPath(new URL(`../.state-${CONTRACT_ID}.json`, import.meta.url))
const state = loadState(file)
state.keeperSecret ??= Keypair.random().secret()
const save = () => saveState(file, state)
save()

const keeper = Keypair.fromSecret(state.keeperSecret)
await fundIfNew(keeper.publicKey())

const watcher = createWatcher({
  state,
  chain: await connectChain(CONTRACT_ID, keeper),
  telegram: TELEGRAM_BOT_TOKEN ? connectTelegram(TELEGRAM_BOT_TOKEN) : undefined,
  appUrl: APP_URL,
  onlyOwners: ONLY_OWNERS.split(',').map((o) => o.trim()).filter(Boolean),
})
console.log(`Watching ${CONTRACT_ID}. Keeper account: ${keeper.publicKey()}`)
console.log(TELEGRAM_BOT_TOKEN ? 'Telegram alerts are on.' : 'No TELEGRAM_BOT_TOKEN, so no alerts: only releasing payments.')

async function forever(job: () => Promise<void>, pause: number) {
  for (;;) {
    try {
      await job()
    } catch (e) {
      console.error(e instanceof Error ? e.message : e)
      await sleep(5000)
    }
    save()
    await sleep(pause)
  }
}
void forever(watcher.tick, ROUND_MS)
if (TELEGRAM_BOT_TOKEN) void forever(watcher.listen, 0)
