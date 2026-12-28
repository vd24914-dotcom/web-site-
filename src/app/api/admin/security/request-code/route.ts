import { NextRequest, NextResponse } from 'next/server'
import { randomInt } from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { CFG, CODE_TTL_MS, getConfig, getTelegramConfig, hashCode, setConfig } from '@/lib/admin-config'
import { sendWith } from '@/lib/telegram'

// Шаг подтверждения: проверяет текущий пароль и отправляет 6-значный код в Telegram.
export async function POST(req: NextRequest) {
  const session: any = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const currentPassword = String(body.currentPassword || '')
  if (!currentPassword) return NextResponse.json({ error: 'Введите текущий пароль' }, { status: 400 })
  const admin = await prisma.admin.findUnique({ where: { id: Number(session.id) } })
  if (!admin || !await bcrypt.compare(currentPassword, admin.passwordHash)) return NextResponse.json({ error: 'Текущий пароль неверный' }, { status: 403 })

  const { token, securityChatIds: chatIds, recipients } = await getTelegramConfig()
  if (!token || !chatIds.length) return NextResponse.json({ error: 'Telegram-бот не настроен. Сначала добавьте токен и получателя в «Настройках»' }, { status: 400 })

  const cfg = await getConfig([CFG.codeSentAt])
  const sentAt = Number(cfg[CFG.codeSentAt] || 0)
  const wait = 60_000 - (Date.now() - sentAt)
  if (wait > 0) return NextResponse.json({ error: `Код уже отправлен. Запросить новый можно через ${Math.ceil(wait / 1000)} с` }, { status: 429 })

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const delivered: string[] = []
  for (const id of chatIds) {
    const r = await sendWith(token, id, `🔐 <b>Fimush.kin — смена данных входа</b>\nКод подтверждения: <code>${code}</code>\nДействует 10 минут. Если это не вы — срочно смените пароль в админке.`)
    if (r?.ok) delivered.push(id)
  }
  if (!delivered.length) return NextResponse.json({ error: 'Telegram не доставил код. Получатель должен написать боту /start; проверьте Chat ID в «Настройках»' }, { status: 502 })

  await setConfig({
    [CFG.codeHash]: hashCode(code),
    [CFG.codeExpires]: String(Date.now() + CODE_TTL_MS),
    [CFG.codeSentAt]: String(Date.now()),
  })
  const names = delivered.map((id) => recipients.find((r) => r.chatId === id)?.name || id)
  return NextResponse.json({ ok: true, expiresIn: CODE_TTL_MS / 1000, recipients: names })
}
