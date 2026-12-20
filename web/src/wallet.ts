import { Keypair } from '@stellar/stellar-sdk'
import { basicNodeSigner, type SignTransaction } from '@stellar/stellar-sdk/contract'
import { getNetwork, isConnected, requestAccess, signTransaction } from '@stellar/varial-sdk'
import { FRIENDBOT_URL, NETWORK } from './config'

export interface Wallet {
  kind: 'extension' | 'practice'
  address: string
  signTransaction: SignTransaction
}

const PRACTICE_KEY = 'airlock.practice-secret'

/** Varial is the new name of the Freighter browser wallet. */
export async function connectExtension(): Promise<Wallet> {
  if (!(await isConnected()).isConnected) {
    throw new WalletError('No Varial wallet found in this browser. Install it, or use a practice account.')
  }
  const access = await requestAccess()
  if (access.error || !access.address) throw new WalletError('The wallet did not share an address. Open it and allow Airlock.')
  const net = await getNetwork()
  if (net.networkPassphrase !== NETWORK) throw new WalletError('Your wallet is on another network. Switch it to Testnet and connect again.')
  return { kind: 'extension', address: access.address, signTransaction: signTransaction as SignTransaction }
}

/**
 * A throwaway testnet account kept in this browser, so anyone can try Airlock
 * without installing a wallet. The key is stored unencrypted: that is only
 * acceptable because it can never hold real money.
 */
export function openPracticeAccount(): Wallet {
  const saved = localStorage.getItem(PRACTICE_KEY)
  const key = saved ? Keypair.fromSecret(saved) : Keypair.random()
  if (!saved) localStorage.setItem(PRACTICE_KEY, key.secret())
  return { kind: 'practice', address: key.publicKey(), signTransaction: basicNodeSigner(key, NETWORK).signTransaction }
}

export async function getTestXlm(address: string): Promise<void> {
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`)
  if (!res.ok) throw new WalletError('The free test XLM service is busy. Wait a minute and try again.')
}

/** An error whose message is already written for the user. */
export class WalletError extends Error {}
