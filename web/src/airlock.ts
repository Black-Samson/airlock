import { contract, rpc } from '@stellar/stellar-sdk'
import { CONTRACT_ID, NETWORK, RPC_URL, TOKEN_ID } from './config'
import type { Quote } from './path'
import type { Wallet } from './wallet'

export interface Rules {
  contact_limit: bigint
  small_limit: bigint
  small_delay: bigint
  large_delay: bigint
  confirm_limit: bigint
}
export interface Account {
  rules: Rules
  guardian?: string | null
}
export interface Transfer {
  owner: string
  to: string
  token: string
  amount: bigint
  created_at: bigint
  release_at: bigint
  status: number
  held: boolean
}
export const PENDING = 0
export const RELEASED = 1

export interface Waiting extends Transfer {
  id: bigint
}

type Call<A, R> = (args: A) => Promise<contract.AssembledTransaction<R>>
type Result<T> = contract.Result<T>

interface AirlockMethods {
  setup: Call<{ owner: string; rules: Rules; guardian?: string }, Result<void>>
  send: Call<{ owner: string; token: string; to: string; amount: bigint; min_delay: bigint }, Result<bigint>>
  release: Call<{ id: bigint }, Result<void>>
  confirm: Call<{ id: bigint }, Result<void>>
  cancel: Call<{ caller: string; id: bigint }, Result<void>>
  get_account: Call<{ owner: string }, Account | null | undefined>
  get_transfer: Call<{ id: bigint }, Transfer | null | undefined>
  get_pending: Call<{ owner: string }, bigint[]>
  contact_since: Call<{ owner: string; contact: string }, bigint>
  quote_delay: Call<{ owner: string; to: string; amount: bigint }, Result<bigint>>
}

const server = new rpc.Server(RPC_URL)

/** The method list comes from the contract itself. */
const openClient = (wallet?: Wallet) =>
  contract.Client.from<AirlockMethods>({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK,
    rpcUrl: RPC_URL,
    publicKey: wallet?.address,
    signTransaction: wallet?.signTransaction,
  })

/** Looks up one payment. Needs no wallet, so a receiver can see it before connecting. */
export async function findPayment(id: bigint): Promise<{ payment: Waiting; confirmLimit: bigint } | null> {
  const client = await openClient()
  const t = await read(client.get_transfer({ id }))
  if (!t) return null
  const account = await read(client.get_account({ owner: t.owner }))
  return { payment: { ...t, id }, confirmLimit: account?.rules.confirm_limit ?? 0n }
}

export async function connectAirlock(wallet: Wallet) {
  const client = await openClient(wallet)
  const me = wallet.address

  return {
    account: async () => (await read(client.get_account({ owner: me }))) ?? null,
    quote: async (to: string, amount: bigint): Promise<Quote> => {
      const [wait, since] = await Promise.all([
        read(client.quote_delay({ owner: me, to, amount })),
        read(client.contact_since({ owner: me, contact: to })),
      ])
      return { wait: Number(wait.unwrap()), contact: since > 0n && Number(since) <= Date.now() / 1000 }
    },
    waiting: async (): Promise<Waiting[]> => {
      const ids = await read(client.get_pending({ owner: me }))
      const all = await Promise.all(ids.map(async (id) => ({ id, t: await read(client.get_transfer({ id })) })))
      return all.flatMap(({ id, t }) => (t ? [{ ...t, id }] : []))
    },
    setup: (rules: Rules, guardian?: string) => write(client.setup({ owner: me, rules, guardian })),
    send: (to: string, amount: bigint) =>
      write(client.send({ owner: me, token: TOKEN_ID, to, amount, min_delay: 0n })),
    release: (id: bigint) => write(client.release({ id })),
    confirm: (id: bigint) => write(client.confirm({ id })),
    cancel: (id: bigint) => write(client.cancel({ caller: me, id })),
  }
}
export type AirlockApi = Awaited<ReturnType<typeof connectAirlock>>

function check<T>(tx: contract.AssembledTransaction<T>) {
  if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) throw new Error(tx.simulation.error)
  return tx
}

async function read<T>(call: Promise<contract.AssembledTransaction<T>>): Promise<T> {
  return check(await call).result
}

/** Signs, sends and waits for the network. Returns the transaction hash. */
async function write<T>(call: Promise<contract.AssembledTransaction<T>>): Promise<string> {
  const sent = await check(await call).signAndSend()
  if (sent.getTransactionResponse?.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error('The network did not confirm the transaction')
  }
  return sent.sendTransactionResponse!.hash
}

/** XLM balance in units, or null when the account does not exist yet. */
export async function getBalance(address: string): Promise<bigint | null> {
  try {
    return BigInt((await server.getAccountEntry(address)).balance.toString())
  } catch (e) {
    if (e instanceof Error && /not found/i.test(e.message)) return null
    throw e
  }
}
