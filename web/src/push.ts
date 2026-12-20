import { WATCHER_URL } from './config'
import { WalletError } from './wallet'

/** The people this browser gets alerts for. The watcher has the real list. */
const KEY = 'airlock.alerts'

const readOwners = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}
const saveOwners = (owners: string[]) => localStorage.setItem(KEY, JSON.stringify(owners))

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const pushIsOn = (owner: string) =>
  pushSupported() && Notification.permission === 'granted' && readOwners().includes(owner)

async function call(path: string, body?: object): Promise<{ key?: string }> {
  let res: Response
  try {
    res = await fetch(WATCHER_URL + path, {
      ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch {
    throw new WalletError('The alert service cannot be reached right now. Try again in a minute.')
  }
  const value = (await res.json()) as { key?: string; error?: string }
  if (!res.ok) throw new WalletError(value.error ?? 'The alert service did not accept this. Try again in a minute.')
  return value
}

const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false
  const bytes = new Uint8Array(a)
  return bytes.length === b.length && bytes.every((x, i) => x === b[i])
}

async function subscribe(): Promise<PushSubscription> {
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  const key = toBytes((await call('/push/key')).key!)
  const current = await pushManager.getSubscription()
  if (current && sameKey(current.options.applicationServerKey, key)) return current
  await current?.unsubscribe() // made for another watcher, which can no longer reach it
  try {
    return await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  } catch (e) {
    console.error(e)
    throw new WalletError('This browser could not turn on alerts. Use another browser or Telegram.')
  }
}

/** Asks for permission, so call it from a button press. */
export async function turnOnPush(owner: string) {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new WalletError('Notifications are blocked. Allow them for this site in your browser settings, then try again.')
  }
  await call('/push/on', { subscription: await subscribe(), owner })
  saveOwners([...new Set([...readOwners(), owner])])
}

/** Tells the watcher again, in case it or the browser lost the subscription. */
export async function renewPush(owner: string) {
  if (pushIsOn(owner)) await call('/push/on', { subscription: await subscribe(), owner })
}

export async function turnOffPush(owner: string) {
  const worker = await navigator.serviceWorker.getRegistration()
  const subscription = await worker?.pushManager.getSubscription()
  if (subscription) await call('/push/off', { subscription, owner })
  saveOwners(readOwners().filter((o) => o !== owner))
}
