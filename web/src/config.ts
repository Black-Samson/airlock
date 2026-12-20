import { Asset, Networks } from '@stellar/stellar-sdk'

// Testnet only. Airlock has not been audited, so there is no mainnet switch.
export const NETWORK = Networks.TESTNET
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const HORIZON_URL = 'https://horizon-testnet.stellar.org'
export const FRIENDBOT_URL = 'https://friendbot.stellar.org'
export const EXPLORER_TX = 'https://stellar.expert/explorer/testnet/tx/'
export const EXPLORER_CONTRACT = 'https://stellar.expert/explorer/testnet/contract/'
export const SOURCE_URL = 'https://github.com/Black-Samson/airlock'
export const CONTRACT_ID: string = import.meta.env.VITE_CONTRACT_ID ?? ''
/** Address of the watcher, which sends alerts to browsers (see the watcher folder), or empty when there is none. */
export const WATCHER_URL: string = (import.meta.env.VITE_WATCHER_URL ?? '').replace(/\/$/, '')
/** Testnet XLM, through its built-in token contract. */
export const TOKEN_ID = Asset.native().contractId(NETWORK)
/** Name of the Telegram bot that alerts guardians (see the watcher folder), or empty when there is none. */
export const TELEGRAM_BOT: string = import.meta.env.VITE_TELEGRAM_BOT ?? ''
