import { NextResponse } from 'next/server'
import { randomInt } from 'crypto'
import { getSession } from '@/lib/auth'
import { CFG, CODE_TTL_MS, getConfig, getTelegramConfig, hashCode, setConfig } from '@/lib/admin-config'
import { sendWith } from '@/lib/telegram'

// Отправляет 6-значный код подтверждения в Telegram администратора.
export async function POST() {
  if (!await getSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { token, securityChatIds: chatIds } = await getTelegramConfig()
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
  if (!delivered.length) return NextResponse.json({ error: 'Telegram не доставил код. Проверьте, что вы написали боту /start и Chat ID верный' }, { status: 502 })

  await setConfig({
    [CFG.codeHash]: hashCode(code),
    [CFG.codeExpires]: String(Date.now() + CODE_TTL_MS),
    [CFG.codeSentAt]: String(Date.now()),
  })
  return NextResponse.json({ ok: true, expiresIn: CODE_TTL_MS / 1000, recipients: delivered.length })
}
