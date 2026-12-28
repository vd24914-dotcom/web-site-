import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { CFG, getConfig, getTelegramConfig, setConfig } from '@/lib/admin-config'
import { getBotInfo, recentChats, sendWith } from '@/lib/telegram'

const mask = (t: string) => (t.length > 10 ? `${t.slice(0, 6)}…${t.slice(-4)}` : '••••')

async function status() {
  const { token, chatIds, channelId, fromDb } = await getTelegramConfig()
  const bot = token ? await getBotInfo(token) : null
  return {
    configured: !!token && chatIds.length > 0,
    hasToken: !!token,
    tokenMasked: token ? mask(token) : '',
    tokenValid: !!bot,
    bot,
    source: token ? (fromDb ? 'db' : 'env') : 'none',
    chatId: chatIds.join(', '),
    channelId,
  }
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
    if (typeof body.chatId === 'string') {
      const ids = body.chatId.split(',').map((s: string) => s.trim()).filter(Boolean)
      if (ids.some((id: string) => !/^-?\d+$/.test(id))) return NextResponse.json({ error: 'Chat ID — это число (может быть отрицательным для групп). Несколько — через запятую' }, { status: 400 })
      updates[CFG.tgChat] = ids.join(',') || null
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
    const { token, chatIds } = await getTelegramConfig()
    if (!token) return NextResponse.json({ error: 'Сначала сохраните токен бота' }, { status: 400 })
    if (!chatIds.length) return NextResponse.json({ error: 'Укажите Chat ID получателя' }, { status: 400 })
    const results = []
    for (const id of chatIds) {
      const r = await sendWith(token, id, '🧶 <b>Fimush.kin</b>\nТестовое сообщение из админки. Уведомления о заявках будут приходить сюда.')
      results.push({ chatId: id, ok: !!r?.ok, error: r?.description || (r ? null : 'Нет ответа от Telegram') })
    }
    const failed = results.filter((r) => !r.ok)
    if (failed.length) return NextResponse.json({ error: `Не доставлено в ${failed.map((f) => f.chatId).join(', ')}: ${failed[0].error || 'ошибка'}. Напишите боту /start и проверьте Chat ID`, results }, { status: 400 })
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
