import { scValToNative, xdr } from '@stellar/stellar-sdk'
import { CONTRACT_ID, HORIZON_URL } from './config'
import { parseAmount } from './format'

export interface PastPayment {
  to: string
  amount: bigint
}

/** The parts of a Horizon operation that we read. */
export interface Operation {
  type: string
  from?: string
  to?: string
  amount?: string
  asset_type?: string
  funder?: string
  account?: string
  starting_balance?: string
  parameters?: { value: string }[]
  asset_balance_changes?: { asset_type: string; type: string; from?: string; to?: string; amount: string }[]
}

/**
 * XLM payments `me` made, oldest first, from operations in that order.
 * Cancelled ones are left out: an address you took your money back from is not
 * one you know, and its amount is not one you usually pay.
 */
export function readPayments(operations: Operation[], me: string, contractId: string): PastPayment[] {
  const paid: (PastPayment & { airlock: boolean })[] = []
  const add = (to: string | undefined, text: string | undefined) => {
    const amount = parseAmount(text ?? '')
    if (to && amount) paid.push({ to, amount, airlock: false })
  }
  for (const op of operations) {
    if (op.type === 'payment' && op.from === me && op.asset_type === 'native') add(op.to, op.amount)
    if (op.type === 'create_account' && op.funder === me) add(op.account, op.starting_balance)
    if (op.type !== 'invoke_host_function') continue

    const [contract, name, owner, , to, amount] = (op.parameters ?? []).map((p) => decode(p.value))
    if (contract !== contractId) continue
    if (name === 'send' && owner === me) paid.push({ to: String(to), amount: BigInt(amount as bigint), airlock: true })
    for (const change of op.asset_balance_changes ?? []) {
      if (change.from !== contractId || change.to !== me) continue
      const refund = parseAmount(change.amount)
      const index = paid.findLastIndex((p) => p.airlock && p.amount === refund)
      if (index >= 0) paid.splice(index, 1)
    }
  }
  return paid.map(({ to, amount }) => ({ to, amount }))
}

function decode(base64: string): unknown {
  try {
    return scValToNative(xdr.ScVal.fromXDR(base64, 'base64'))
  } catch {
    return undefined // a kind of value we do not need
  }
}

async function getJson(path: string) {
  const res = await fetch(HORIZON_URL + path)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Horizon answered ${res.status}`)
  return res.json()
}

/** The last 200 things this account did, as payments. */
export async function loadPayments(me: string): Promise<PastPayment[]> {
  const page = await getJson(`/accounts/${me}/operations?order=desc&limit=200`)
  return readPayments((page?._embedded.records ?? []).reverse(), me, CONTRACT_ID)
}

/** When an account was first used, in seconds. Null when it never was. */
export async function firstUsed(address: string): Promise<number | null> {
  if (!(await getJson(`/accounts/${address}`))) return null
  const page = await getJson(`/accounts/${address}/operations?order=asc&limit=1`)
  const first = page?._embedded.records[0]?.created_at
  // It exists, but its first days are older than the server remembers.
  return first ? Date.parse(first) / 1000 : 0
}
