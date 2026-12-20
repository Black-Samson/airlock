export interface Update {
  update_id: number
  message?: { text?: string; chat: { id: number; type: string } }
}
/** 'gone': this chat blocked the bot. 'refused': Telegram will never accept this message. */
export type Delivery = 'sent' | 'gone' | 'refused' | 'retry'

export interface Telegram {
  updates(offset: number): Promise<Update[]>
  send(chat: number, text: string, link?: string): Promise<Delivery>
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
    send: async (chat, text, link) => {
      // Telegram refuses buttons that do not go to an https address.
      const button = link?.startsWith('https://')
      const { status, json } = await call('sendMessage', {
        chat_id: chat,
        text: link && !button ? `${text}\n\n${link}` : text,
        link_preview_options: { is_disabled: true },
        ...(button && { reply_markup: { inline_keyboard: [[{ text: 'Open to cancel or approve', url: link }]] } }),
      })
      if (json.ok) return 'sent'
      console.error(`Telegram did not accept a message: ${json.description}`)
      if (status === 403) return 'gone'
      return status === 400 ? 'refused' : 'retry'
    },
  }
}
