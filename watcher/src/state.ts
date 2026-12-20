import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { Subscription, VapidKeys } from './push'

/** A payment that is still waiting. Times are in seconds. */
export interface Open {
  owner: string
  releaseAt: number
  /** Failed release attempts, and when to try again. */
  tries: number
  retryAt: number
}
/** 'gone': this chat blocked the alerts. 'refused': this message will never be accepted. */
export type Delivery = 'sent' | 'gone' | 'refused' | 'retry'

/** What a chat was already told about one owner. */
export interface Seen {
  /** When the waiting change takes effect, or null when there is none. */
  change: number | null
  /** The change we already gave the one-hour warning for. */
  reminded?: number
  contacts: string[]
}
export interface Message {
  /** A Telegram chat number, or `web:…` for a browser. */
  chat: string
  text: string
  /** When it was written, in seconds. */
  at: number
  /** The owner whose guardian page the message links to. */
  owner?: string
  /** The payment it is about, for the Cancel and Approve buttons. */
  payment?: number
}
export interface State {
  /** The first payment number not looked at yet. */
  nextId: number
  open: Record<string, Open>
  /** Chat id, then owner address. */
  subs: Record<string, Record<string, Seen>>
  /** Messages not delivered yet, so a Telegram outage loses no alerts. */
  outbox: Message[]
  telegramOffset: number
  /** Where to reach each `web:…` chat. */
  browsers: Record<string, Subscription>
  /** Proves to the push services that alerts come from this watcher. */
  vapid?: VapidKeys
  /** Testnet account that pays the fees for releasing. It can never take the payments. */
  keeperSecret?: string
}

export const emptyState = (): State => ({ nextId: 1, open: {}, subs: {}, outbox: [], telegramOffset: 0, browsers: {} })

export const loadState = (file: string): State =>
  existsSync(file) ? { ...emptyState(), ...JSON.parse(readFileSync(file, 'utf8')) } : emptyState()

/** Written to a second file first, so a crash cannot leave half a file. Only this user can read it. */
export function saveState(file: string, state: State) {
  writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 2), { mode: 0o600 })
  renameSync(`${file}.tmp`, file)
}
