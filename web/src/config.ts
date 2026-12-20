import { Asset, Networks } from '@stellar/stellar-sdk'

// Testnet only. Airlock has not been audited, so there is no mainnet switch.
export const NETWORK = Networks.TESTNET
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const HORIZON_URL = 'https://horizon-testnet.stellar.org'
export const FRIENDBOT_URL = 'https://friendbot.stellar.org'
export const EXPLORER_TX = 'https://stellar.expert/explorer/testnet/tx/'
export const CONTRACT_ID: string = import.meta.env.VITE_CONTRACT_ID ?? ''
/** Testnet XLM, through its built-in token contract. */
export const TOKEN_ID = Asset.native().contractId(NETWORK)
