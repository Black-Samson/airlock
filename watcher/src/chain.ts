import { Asset, contract, Keypair, Networks, rpc } from '@stellar/stellar-sdk'

// Testnet only, like the web app.
const NETWORK = Networks.TESTNET
const RPC_URL = 'https://soroban-testnet.stellar.org'
const FRIENDBOT_URL = 'https://friendbot.stellar.org'
export const XLM = Asset.native().contractId(NETWORK)

export const PENDING = 0

export interface Transfer {
  owner: string
  to: string
  token: string
  amount: bigint
  release_at: bigint
  status: number
  held: boolean
}
export interface Protection {
  guardian: string | null
  /** When a waiting change takes effect, or null. */
  change: number | null
  contacts: { address: string; since: number }[]
}
/** Everything the watcher needs from the blockchain. */
export interface Chain {
  transfer(id: number): Promise<Transfer | null>
  /** Null when Airlock is not turned on for this address. */
  protection(owner: string): Promise<Protection | null>
  release(id: number): Promise<string>
}

type Call<A, R> = (args: A) => Promise<contract.AssembledTransaction<R>>
interface Methods {
  get_transfer: Call<{ id: bigint }, Transfer | null | undefined>
  get_account: Call<{ owner: string }, { guardian?: string | null } | null | undefined>
  get_change: Call<{ owner: string }, { effective_at: bigint } | null | undefined>
  get_contacts: Call<{ owner: string }, Map<string, bigint> | [string, bigint][]>
  release: Call<{ id: bigint }, contract.Result<void>>
}

function check<T>(tx: contract.AssembledTransaction<T>) {
  if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) throw new Error(tx.simulation.error)
  return tx
}
const read = async <T>(call: Promise<contract.AssembledTransaction<T>>) => check(await call).result

export async function connectChain(contractId: string, keeper: Keypair): Promise<Chain> {
  const client = await contract.Client.from<Methods>({
    contractId,
    networkPassphrase: NETWORK,
    rpcUrl: RPC_URL,
    publicKey: keeper.publicKey(),
    ...contract.basicNodeSigner(keeper, NETWORK),
  })
  return {
    transfer: async (id) => (await read(client.get_transfer({ id: BigInt(id) }))) ?? null,
    protection: async (owner) => {
      const [account, change, contacts] = await Promise.all([
        read(client.get_account({ owner })),
        read(client.get_change({ owner })),
        read(client.get_contacts({ owner })),
      ])
      if (!account) return null
      return {
        guardian: account.guardian ?? null,
        change: change ? Number(change.effective_at) : null,
        contacts: [...contacts].map(([address, since]) => ({ address, since: Number(since) })),
      }
    },
    release: async (id) => {
      const sent = await check(await client.release({ id: BigInt(id) })).signAndSend()
      if (sent.getTransactionResponse?.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
        throw new Error('The network did not confirm the transaction')
      }
      return sent.sendTransactionResponse!.hash
    },
  }
}

/** Gives a new keeper account free test XLM for fees. */
export async function fundIfNew(address: string) {
  try {
    await new rpc.Server(RPC_URL).getAccountEntry(address)
  } catch (e) {
    if (!(e instanceof Error && /not found/i.test(e.message))) throw e
    const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`)
    if (!res.ok) throw new Error(`Friendbot did not fund the keeper account (${res.status})`)
  }
}
