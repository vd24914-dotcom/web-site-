import { getTelegramConfig } from '@/lib/admin-config'

async function tg(token: string, chatId: string | undefined, method: string, payload: any): Promise<any> {
  if (!token || !chatId) return null
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, ...payload }),
    })
    return await res.json().catch(() => ({ ok: res.ok }))
  } catch {
    return null
  }
}

const stripTags = (s: string) => s.replace(/<\/?[^>]+>/g, '')

// Текст в произвольный чат/канал. Если HTML-разметка отклонена — повтор обычным текстом.
async function send(token: string, chatId: string | undefined, text: string) {
  const r = await tg(token, chatId, 'sendMessage', { text, parse_mode: 'HTML' })
  if (!r || r.ok === false) return tg(token, chatId, 'sendMessage', { text: stripTags(text) })
  return r
}

// Фото с подписью. Если не прошло — отправляем текстом.
async function sendPhoto(token: string, chatId: string | undefined, photoUrl: string, caption: string) {
  const r = await tg(token, chatId, 'sendPhoto', { photo: photoUrl, caption, parse_mode: 'HTML' })
  if (!r || r.ok === false) return send(token, chatId, caption)
  return r
}

// Альбом (до 10 фото за раз) с подписью к каждому. Если Telegram отклонил — по одному фото.
async function sendAlbum(token: string, chatId: string | undefined, media: { url: string; caption: string }[]) {
  for (let i = 0; i < media.length; i += 10) {
    const chunk = media.slice(i, i + 10)
    const r = await tg(token, chatId, 'sendMediaGroup', { media: chunk.map((m) => ({ type: 'photo', media: m.url, caption: m.caption, parse_mode: 'HTML' })) })
    if (!r || r.ok === false) for (const m of chunk) await sendPhoto(token, chatId, m.url, m.caption)
  }
}

// ── Заявки → один или несколько получателей (Chat ID через запятую) ──
export async function sendTelegram(text: string) {
  const { token, chatIds } = await getTelegramConfig()
  for (const id of chatIds) await send(token, id, text)
}
export async function sendTelegramPhoto(photoUrl: string, caption: string) {
  const { token, chatIds } = await getTelegramConfig()
  for (const id of chatIds) await sendPhoto(token, id, photoUrl, caption)
}
export async function sendTelegramAlbum(media: { url: string; caption: string }[]) {
  const { token, chatIds } = await getTelegramConfig()
  for (const id of chatIds) await sendAlbum(token, id, media)
}

// ── Новости → Telegram-канал ──
export async function sendChannel(text: string) {
  const { token, channelId } = await getTelegramConfig()
  return send(token, channelId, text)
}
export async function sendChannelPhoto(photoUrl: string, caption: string) {
  const { token, channelId } = await getTelegramConfig()
  return sendPhoto(token, channelId, photoUrl, caption)
}

// ── Служебные вызовы для админки ──
/** Отправить текст в конкретный чат указанным токеном; возвращает ответ Telegram. */
export async function sendWith(token: string, chatId: string, text: string) {
  return send(token, chatId, text)
}
/** Проверить токен: getMe → имя бота или null. */
export async function getBotInfo(token: string): Promise<{ username: string; name: string } | null> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`)
    const j = await res.json()
    if (!j?.ok) return null
    return { username: j.result.username, name: j.result.first_name }
  } catch {
    return null
  }
}
/** Чаты, которые недавно писали боту (для подсказки Chat ID). */
export async function recentChats(token: string): Promise<{ id: string; title: string; type: string }[]> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=100`)
    const j = await res.json()
    if (!j?.ok) return []
    const seen = new Map<string, { id: string; title: string; type: string }>()
    for (const u of j.result as any[]) {
      const chat = u.message?.chat || u.channel_post?.chat || u.my_chat_member?.chat || u.edited_message?.chat
      if (!chat) continue
      const id = String(chat.id)
      const title = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || (chat.username ? '@' + chat.username : id)
      seen.set(id, { id, title, type: chat.type })
    }
    return [...seen.values()]
  } catch {
    return []
  }
}
