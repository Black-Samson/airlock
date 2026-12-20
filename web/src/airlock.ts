import { contract, rpc } from '@stellar/stellar-sdk'
import { CONTRACT_ID, NETWORK, RPC_URL, TOKEN_ID } from './config'
import { firstUsed, loadPayments } from './history'
import { canConfirm, type Quote } from './path'
import { assessRisk, CHECK_FAILED, findLookAlike, type Sign } from './risk'
import type { Wallet } from './wallet'

export interface Rules {
  contact_limit: bigint
  small_limit: bigint
  small_delay: bigint
  large_delay: bigint
  confirm_limit: bigint
  confirm_total: bigint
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
  /** The receiver can confirm it right now to skip the wait. */
  confirmable: boolean
}
export interface Contact {
  address: string
  /** When it became, or becomes, trusted (seconds). */
  since: number
}
/** Everything known about a payment before it is sent. */
export interface Check {
  quote: Quote
  signs: Sign[]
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
  confirm_left: Call<{ owner: string; to: string }, Result<bigint>>
  get_contacts: Call<{ owner: string }, Map<string, bigint> | [string, bigint][]>
  add_contact: Call<{ owner: string; contact: string }, Result<bigint>>
  remove_contact: Call<{ caller: string; owner: string; contact: string }, Result<void>>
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
export async function findPayment(id: bigint): Promise<Waiting | null> {
  const client = await openClient()
  const t = await read(client.get_transfer({ id }))
  if (!t) return null
  const left = (await read(client.confirm_left({ owner: t.owner, to: t.to }))).unwrap()
  return { ...t, id, confirmable: canConfirm(t, left) }
}

export async function connectAirlock(wallet: Wallet) {
  const client = await openClient(wallet)
  const me = wallet.address

  const quote = async (to: string, amount: bigint): Promise<Quote> => {
    const [wait, since, left] = await Promise.all([
      read(client.quote_delay({ owner: me, to, amount })),
      read(client.contact_since({ owner: me, contact: to })),
      read(client.confirm_left({ owner: me, to })),
    ])
    const contact = since > 0n && Number(since) <= Date.now() / 1000
    return { wait: Number(wait.unwrap()), contact, confirmLeft: left.unwrap() }
  }
  const contacts = async (): Promise<Contact[]> =>
    [...(await read(client.get_contacts({ owner: me })))].map(([address, since]) => ({ address, since: Number(since) }))

  return {
    contacts,
    addContact: (contact: string) => write(client.add_contact({ owner: me, contact })),
    removeContact: (contact: string) => write(client.remove_contact({ caller: me, owner: me, contact })),
    /** The address this one imitates, if any. Throws when the history cannot be read. */
    lookAlike: async (address: string) => {
      const [list, payments] = await Promise.all([contacts(), loadPayments(me)])
      return findLookAlike(address, [me, ...list.map((c) => c.address), ...payments.map((p) => p.to)])
    },
    /** Asks the contract how the payment will go, and looks for warning signs. */
    check: async (to: string, amount: bigint): Promise<Check> => {
      const quoted = await quote(to, amount)
      if (quoted.wait === 0) return { quote: quoted, signs: [] } // trusted contact, within the limit
      try {
        const [list, payments, used] = await Promise.all([contacts(), loadPayments(me), firstUsed(to)])
        const known = [me, ...list.map((c) => c.address)]
        return { quote: quoted, signs: assessRisk({ to, amount, now: Date.now() / 1000, firstUsed: used, payments, known }) }
      } catch (e) {
        console.error(e)
        return { quote: quoted, signs: [CHECK_FAILED] }
      }
    },
    account: async () => (await read(client.get_account({ owner: me }))) ?? null,
    waiting: async (): Promise<Waiting[]> => {
      const ids = await read(client.get_pending({ owner: me }))
      const all = await Promise.all(ids.map(async (id) => ({ id, t: await read(client.get_transfer({ id })) })))
      const receivers = [...new Set(all.flatMap(({ t }) => (t ? [t.to] : [])))]
      const left = new Map(
        await Promise.all(
          receivers.map(async (to) => [to, (await read(client.confirm_left({ owner: me, to }))).unwrap()] as const),
        ),
      )
      return all.flatMap(({ id, t }) => (t ? [{ ...t, id, confirmable: canConfirm(t, left.get(t.to) ?? 0n) }] : []))
    },
    setup: (rules: Rules, guardian?: string) => write(client.setup({ owner: me, rules, guardian })),
    /** `hold` is the shortest wait in seconds that the risk check asks for, or 0. */
    send: (to: string, amount: bigint, hold: number) =>
      write(client.send({ owner: me, token: TOKEN_ID, to, amount, min_delay: BigInt(hold) })),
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
