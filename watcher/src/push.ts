import { createHash } from 'node:crypto'
import { generateVAPIDKeys, sendNotification } from 'web-push'
import type { Delivery } from './state'

export interface Subscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}
export interface VapidKeys {
  publicKey: string
  privateKey: string
}

/**
 * The push services of Chrome, Edge, Firefox and Safari. The watcher sends
 * requests to the address a browser gives it, so any other host is refused:
 * otherwise strangers could aim it at machines of their choice.
 */
const HOSTS = [/^fcm\.googleapis\.com$/, /\.notify\.windows\.com$/, /\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/]

const bytes = (text: unknown) => (typeof text === 'string' ? Buffer.from(text, 'base64url').length : 0)

/** Returns a clean copy, or null when this is not a subscription from a real browser. */
export function parseSubscription(value: unknown): Subscription | null {
  const { endpoint, keys } = (value ?? {}) as Partial<Subscription>
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !URL.canParse(endpoint)) return null
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || url.port || url.username || !HOSTS.some((h) => h.test(url.hostname))) return null
  if (bytes(keys?.p256dh) !== 65 || bytes(keys?.auth) !== 16) return null
  return { endpoint, keys: { p256dh: keys!.p256dh, auth: keys!.auth } }
}

/** One browser is one chat, named after its push address. */
export const webChat = (endpoint: string) => `web:${createHash('sha256').update(endpoint).digest('hex').slice(0, 32)}`

export const newVapidKeys = (): VapidKeys => generateVAPIDKeys()

export interface Push {
  send(to: Subscription, text: string, owner?: string, payment?: number): Promise<Delivery>
}

export function connectPush(keys: VapidKeys, appUrl: string): Push {
  // Push services want a contact address. It has to be https or an email.
  const subject = appUrl.startsWith('https://') ? appUrl : 'https://example.com'
  return {
    send: async (to, text, owner, payment) => {
      const [title, ...rest] = text.split('\n')
      try {
        await sendNotification(to, JSON.stringify({ title, body: rest.join('\n').trim(), owner, payment }), {
          vapidDetails: { subject, ...keys },
          TTL: 24 * 60 * 60,
          urgency: 'high',
          timeout: 10_000,
        })
        return 'sent'
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        console.error(`A push service did not accept a message: ${status ?? (e as Error).message}`)
        if (status === 404 || status === 410 || status === 403) return 'gone'
        return status === 400 || status === 413 ? 'refused' : 'retry'
      }
    },
  }
}
