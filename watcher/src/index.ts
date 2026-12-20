import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { Keypair } from '@stellar/stellar-sdk'
import { connectChain, fundIfNew } from './chain'
import { createHttp } from './http'
import { connectPush, newVapidKeys } from './push'
import { loadState, saveState } from './state'
import { connectTelegram } from './telegram'
import { createWatcher } from './watcher'

const ROUND_MS = 10_000

const { CONTRACT_ID, TELEGRAM_BOT_TOKEN, ONLY_OWNERS = '' } = process.env
const APP_URL = process.env.APP_URL || 'http://localhost:5173'
const PORT = Number(process.env.PORT || 8787)
/** On a host, this has to be a disk that survives a restart. */
const STATE_DIR = process.env.STATE_DIR || fileURLToPath(new URL('..', import.meta.url))
if (!CONTRACT_ID) {
  console.error('No contract is set. Copy .env.example to .env in the watcher folder.')
  process.exit(1)
}

// One file per contract, because payment numbers start again at 1 in a new one.
const file = join(STATE_DIR, `.state-${CONTRACT_ID}.json`)
const state = loadState(file)
state.keeperSecret ??= Keypair.random().secret()
state.vapid ??= newVapidKeys()
const save = () => saveState(file, state)
save()

/** Hosts restart a program that stops only a few times, so a slow network at startup must not stop it. */
async function patiently<T>(what: string, job: () => Promise<T>): Promise<T> {
  for (let pause = 5; ; pause = Math.min(pause * 2, 300)) {
    try {
      return await job()
    } catch (e) {
      console.error(`${what} failed, trying again in ${pause} seconds: ${e instanceof Error ? e.message : e}`)
      await sleep(pause * 1000)
    }
  }
}

const keeper = Keypair.fromSecret(state.keeperSecret)
await patiently('Funding the keeper account', () => fundIfNew(keeper.publicKey()))

const watcher = createWatcher({
  state,
  chain: await patiently('Connecting to Stellar', () => connectChain(CONTRACT_ID, keeper)),
  telegram: TELEGRAM_BOT_TOKEN ? connectTelegram(TELEGRAM_BOT_TOKEN) : undefined,
  push: connectPush(state.vapid, APP_URL),
  appUrl: APP_URL,
  onlyOwners: ONLY_OWNERS.split(',').map((o) => o.trim()).filter(Boolean),
})
// Hosts stop the program with SIGTERM when they deploy a new version.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    save()
    process.exit(0)
  })
}
console.log(`Watching ${CONTRACT_ID}. Keeper account: ${keeper.publicKey()}`)
console.log(TELEGRAM_BOT_TOKEN ? 'Telegram alerts are on.' : 'No TELEGRAM_BOT_TOKEN, so no Telegram alerts.')

createHttp({
  publicKey: state.vapid.publicKey,
  appUrl: APP_URL,
  follow: async (to, owner) => {
    const problem = await watcher.followInBrowser(to, owner)
    save()
    return problem
  },
  unfollow: (to, owner) => {
    watcher.unfollowInBrowser(to, owner)
    save()
  },
}).listen(PORT, () => console.log(`Browsers can turn alerts on at port ${PORT}, from ${new URL(APP_URL).origin}.`))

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
