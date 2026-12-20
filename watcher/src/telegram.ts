import type { Delivery } from './state'

export interface Update {
  update_id: number
  message?: { text?: string; chat: { id: number; type: string } }
}

/** A button that opens a web page. */
export interface LinkButton {
  text: string
  url: string
}

export interface Telegram {
  updates(offset: number): Promise<Update[]>
  /** The last button goes on a line of its own. */
  send(chat: string, text: string, buttons?: LinkButton[]): Promise<Delivery>
}

const POLL_SECONDS = 25

export function connectTelegram(token: string): Telegram {
  const call = async (method: string, body: object) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout((POLL_SECONDS + 10) * 1000),
    })
    return { status: res.status, json: (await res.json()) as { ok: boolean; result?: unknown; description?: string } }
  }
  return {
    updates: async (offset) => {
      const { json } = await call('getUpdates', { offset, timeout: POLL_SECONDS, allowed_updates: ['message'] })
      if (!json.ok) throw new Error(`Telegram: ${json.description}`)
      return json.result as Update[]
    },
    send: async (chat, text, buttons = []) => {
      // Telegram refuses buttons that do not go to an https address: then the page's address goes in the text.
      const asButtons = buttons.length > 0 && buttons.every((b) => b.url.startsWith('https://'))
      const page = buttons.at(-1)
      const { status, json } = await call('sendMessage', {
        chat_id: chat,
        text: page && !asButtons ? `${text}\n\n${page.text}: ${page.url}` : text,
        link_preview_options: { is_disabled: true },
        ...(asButtons && {
          reply_markup: { inline_keyboard: [buttons.slice(0, -1), [page!]].filter((row) => row.length > 0) },
        }),
      })
      if (json.ok) return 'sent'
      console.error(`Telegram did not accept a message: ${json.description}`)
      if (status === 403) return 'gone'
      return status === 400 ? 'refused' : 'retry'
    },
  }
}
