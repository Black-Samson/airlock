import { createServer, type IncomingMessage } from 'node:http'
import { parseGuardianLink } from '../../web/src/path'
import { parseSubscription, type Subscription } from './push'

const MAX_BODY = 4096

interface Options {
  publicKey: string
  appUrl: string
  /** Turns alerts on. Returns what went wrong in plain words, or null. */
  follow: (to: Subscription, owner: string) => Promise<string | null>
  unfollow: (to: Subscription, owner: string) => void
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > MAX_BODY) return null
  }
  try {
    const value = JSON.parse(body)
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

/** The small web server where browsers turn alerts on and off. */
export function createHttp({ publicKey, appUrl, follow, unfollow }: Options) {
  const origin = new URL(appUrl).origin
  return createServer(async (req, res) => {
    const reply = (status: number, value: object) => {
      res.writeHead(status, {
        'content-type': 'application/json',
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'content-type',
      })
      res.end(JSON.stringify(value))
    }
    try {
      if (req.method === 'OPTIONS') return reply(200, {})
      if (req.method === 'GET' && req.url === '/') return reply(200, { ok: true })
      if (req.method === 'GET' && req.url === '/push/key') return reply(200, { key: publicKey })
      if (req.method !== 'POST' || (req.url !== '/push/on' && req.url !== '/push/off')) {
        return reply(404, { error: 'Not found.' })
      }
      const body = await readJson(req)
      const to = parseSubscription(body?.subscription)
      const owner = typeof body?.owner === 'string' ? parseGuardianLink(body.owner) : null
      if (!to || !owner) return reply(400, { error: 'This browser’s alerts are not supported.' })
      if (req.url === '/push/off') {
        unfollow(to, owner)
        return reply(200, {})
      }
      const error = await follow(to, owner)
      return error ? reply(409, { error }) : reply(200, {})
    } catch (e) {
      console.error(e instanceof Error ? e.message : e)
      if (!res.headersSent) reply(500, { error: 'Something went wrong. Try again in a minute.' })
    }
  })
}
