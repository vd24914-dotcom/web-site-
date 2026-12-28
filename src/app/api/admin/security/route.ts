import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getSession, signToken, COOKIE } from '@/lib/auth'
import { CFG, getConfig, getTelegramConfig, hashCode, setConfig } from '@/lib/admin-config'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function GET() {
  const session: any = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = await prisma.admin.findUnique({ where: { id: Number(session.id) } })
  const { token, securityChatIds } = await getTelegramConfig()
  return NextResponse.json({ email: admin?.email || session.email, telegramReady: !!token && securityChatIds.length > 0 })
}

// Смена email и/или пароля. Нужны текущий пароль и код из Telegram (если бот настроен).
export async function POST(req: NextRequest) {
  const session: any = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const currentPassword = String(body.currentPassword || '')
  const newEmail = String(body.newEmail || '').trim().toLowerCase()
  const newPassword = String(body.newPassword || '')
  const code = String(body.code || '').replace(/\D/g, '')

  const admin = await prisma.admin.findUnique({ where: { id: Number(session.id) } })
  if (!admin) return NextResponse.json({ error: 'Администратор не найден' }, { status: 404 })

  if (!newEmail && !newPassword) return NextResponse.json({ error: 'Укажите новый email и/или новый пароль' }, { status: 400 })
  if (newEmail && !EMAIL_RE.test(newEmail)) return NextResponse.json({ error: 'Некорректный email' }, { status: 400 })
  if (newPassword && newPassword.length < 8) return NextResponse.json({ error: 'Пароль должен быть не короче 8 символов' }, { status: 400 })
  if (!currentPassword) return NextResponse.json({ error: 'Введите текущий пароль' }, { status: 400 })
  if (!await bcrypt.compare(currentPassword, admin.passwordHash)) return NextResponse.json({ error: 'Текущий пароль неверный' }, { status: 403 })

  const { token, securityChatIds } = await getTelegramConfig()
  const telegramReady = !!token && securityChatIds.length > 0
  if (telegramReady) {
    const cfg = await getConfig([CFG.codeHash, CFG.codeExpires])
    if (!cfg[CFG.codeHash]) return NextResponse.json({ error: 'Сначала запросите код подтверждения в Telegram' }, { status: 400 })
    if (Date.now() > Number(cfg[CFG.codeExpires] || 0)) return NextResponse.json({ error: 'Код истёк. Запросите новый' }, { status: 400 })
    if (code.length !== 6 || hashCode(code) !== cfg[CFG.codeHash]) return NextResponse.json({ error: 'Неверный код подтверждения' }, { status: 403 })
  }

  if (newEmail && newEmail !== admin.email) {
    const taken = await prisma.admin.findUnique({ where: { email: newEmail } })
    if (taken) return NextResponse.json({ error: 'Этот email уже используется' }, { status: 409 })
  }

  const data: { email?: string; passwordHash?: string } = {}
  if (newEmail && newEmail !== admin.email) data.email = newEmail
  if (newPassword) data.passwordHash = await bcrypt.hash(newPassword, 12)
  if (!Object.keys(data).length) return NextResponse.json({ error: 'Новые данные совпадают с текущими' }, { status: 400 })

  const updated = await prisma.admin.update({ where: { id: admin.id }, data })
  await setConfig({ [CFG.codeHash]: null, [CFG.codeExpires]: null })

  if (telegramReady) {
    const { sendTelegram } = await import('@/lib/telegram')
    const what = [data.email ? `email → ${data.email}` : '', data.passwordHash ? 'пароль' : ''].filter(Boolean).join(', ')
    await sendTelegram(`✅ <b>Fimush.kin</b>\nДанные входа в админку изменены: ${what}.`).catch(() => {})
  }

  // Переподписываем сессию с новым email, чтобы не разлогинивать
  const jwt = await signToken({ id: updated.id, email: updated.email })
  const res = NextResponse.json({ ok: true, email: updated.email, changed: { email: !!data.email, password: !!data.passwordHash } })
  res.cookies.set(COOKIE, jwt, { httpOnly: true, path: '/', maxAge: 60 * 60 * 24 * 7, sameSite: 'lax' })
  return res
}
