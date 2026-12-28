import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { CFG, getConfig, getTelegramConfig, setConfig, type Recipient } from '@/lib/admin-config'
import { getBotInfo, recentChats, sendWith } from '@/lib/telegram'

const mask = (t: string) => (t.length > 10 ? `${t.slice(0, 6)}…${t.slice(-4)}` : '••••')

async function status() {
  const { token, recipients, chatIds, securityChatIds, channelId, fromDb } = await getTelegramConfig()
  const bot = token ? await getBotInfo(token) : null
  return {
    configured: !!token && recipients.length > 0,
    hasToken: !!token,
    tokenMasked: token ? mask(token) : '',
    tokenValid: !!bot,
    bot,
    source: token ? (fromDb ? 'db' : 'env') : 'none',
    recipients,
    ordersCount: chatIds.length,
    securityCount: securityChatIds.length,
    channelId,
  }
}

function parseRecipientsInput(input: any): Recipient[] | string {
  if (!Array.isArray(input)) return 'Список получателей не распознан'
  const out: Recipient[] = []
  for (const r of input) {
    const chatId = String(r?.chatId ?? '').trim()
    if (!/^-?\d+$/.test(chatId)) return `Chat ID «${chatId || 'пусто'}» — это должно быть число (для групп может быть отрицательным)`
    if (out.some((x) => x.chatId === chatId)) return `Chat ID ${chatId} указан дважды`
    out.push({ chatId, name: String(r?.name || '').trim().slice(0, 60), orders: r?.orders !== false, security: r?.security !== false })
  }
  return out
}

export async function GET() {
  if (!await getSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await status())
}

export async function POST(req: NextRequest) {
  if (!await getSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const action = String(body.action || 'save')

  if (action === 'save') {
    const updates: Record<string, string | null> = {}
    if (typeof body.token === 'string' && body.token.trim()) {
      const token = body.token.trim()
      if (!/^\d+:[\w-]{30,}$/.test(token)) return NextResponse.json({ error: 'Токен выглядит неверно. Он имеет вид 123456789:AAH…' }, { status: 400 })
      const bot = await getBotInfo(token)
      if (!bot) return NextResponse.json({ error: 'Telegram не принял токен. Проверьте его у @BotFather' }, { status: 400 })
      updates[CFG.tgToken] = token
    } else if (body.clearToken) {
      updates[CFG.tgToken] = null
    }
    if (body.recipients !== undefined) {
      const parsed = parseRecipientsInput(body.recipients)
      if (typeof parsed === 'string') return NextResponse.json({ error: parsed }, { status: 400 })
      updates[CFG.tgRecipients] = JSON.stringify(parsed)
      updates[CFG.tgChat] = parsed.filter((r) => r.orders).map((r) => r.chatId).join(',') || null // для совместимости
    }
    if (typeof body.channelId === 'string') {
      const ch = body.channelId.trim()
      if (ch && !/^(-?\d+|@[\w]{5,})$/.test(ch)) return NextResponse.json({ error: 'ID канала — число вида -100… или @имя_канала' }, { status: 400 })
      updates[CFG.tgChannel] = ch || null
    }
    await setConfig(updates)
    return NextResponse.json({ ok: true, ...(await status()) })
  }

  if (action === 'test') {
    const { token, recipients } = await getTelegramConfig()
    if (!token) return NextResponse.json({ error: 'Сначала сохраните токен бота' }, { status: 400 })
    // Можно проверить одного получателя (chatId) или всех сохранённых
    const targets = body.chatId ? [String(body.chatId)] : recipients.map((r) => r.chatId)
    if (!targets.length) return NextResponse.json({ error: 'Добавьте хотя бы одного получателя' }, { status: 400 })
    const results = []
    for (const id of targets) {
      const name = recipients.find((r) => r.chatId === id)?.name
      const r = await sendWith(token, id, `🧶 <b>Fimush.kin</b>\nПривет${name ? `, ${name}` : ''}! Это тестовое сообщение из админки. Сюда будут приходить уведомления бота.`)
      results.push({ chatId: id, ok: !!r?.ok, error: r?.description || (r ? null : 'Нет ответа от Telegram') })
    }
    const failed = results.filter((r) => !r.ok)
    if (failed.length) return NextResponse.json({ error: `Не доставлено (${failed.map((f) => f.chatId).join(', ')}): ${failed[0].error || 'ошибка'}. Этот человек должен сам написать боту /start`, results }, { status: 400 })
    return NextResponse.json({ ok: true, results })
  }

  if (action === 'chats') {
    const cfg = await getConfig([CFG.tgToken])
    const token = (typeof body.token === 'string' && body.token.trim()) || cfg[CFG.tgToken] || process.env.TELEGRAM_BOT_TOKEN || ''
    if (!token) return NextResponse.json({ error: 'Сначала введите или сохраните токен бота' }, { status: 400 })
    const chats = await recentChats(token)
    return NextResponse.json({ ok: true, chats })
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
