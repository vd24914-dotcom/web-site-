import { prisma } from '@/lib/prisma'
import { createHash } from 'crypto'

/** Ключи служебных настроек админки (таблица AdminConfig). */
export const CFG = {
  tgToken: 'telegram_bot_token',
  tgChat: 'telegram_chat_id',
  tgChannel: 'telegram_channel_id',
  codeHash: 'security_code_hash',
  codeExpires: 'security_code_expires',
  codeSentAt: 'security_code_sent_at',
} as const

export async function getConfig(keys?: string[]): Promise<Record<string, string>> {
  const rows = await prisma.adminConfig
    .findMany(keys ? { where: { key: { in: keys } } } : undefined)
    .catch(() => [] as { key: string; value: string }[])
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export async function setConfig(values: Record<string, string | null | undefined>) {
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined || value === '') {
      await prisma.adminConfig.delete({ where: { key } }).catch(() => {})
    } else {
      await prisma.adminConfig.upsert({ where: { key }, update: { value }, create: { key, value } })
    }
  }
}

/** Токен бота и чаты: из базы (настраивается в админке), иначе из переменных окружения. */
export async function getTelegramConfig() {
  const cfg = await getConfig([CFG.tgToken, CFG.tgChat, CFG.tgChannel])
  const envToken = process.env.TELEGRAM_BOT_TOKEN
  const token = cfg[CFG.tgToken] || (envToken && envToken !== 'your_bot_token_here' ? envToken : '')
  const chatIds = (cfg[CFG.tgChat] || process.env.TELEGRAM_CHAT_ID || '').split(',').map((s) => s.trim()).filter(Boolean)
  const channelId = cfg[CFG.tgChannel] || process.env.TELEGRAM_CHANNEL_ID || ''
  return { token, chatIds, channelId, fromDb: !!cfg[CFG.tgToken] }
}

/** Код подтверждения живёт 10 минут; в базе хранится только его хеш. */
export const CODE_TTL_MS = 10 * 60 * 1000
export const hashCode = (code: string) => createHash('sha256').update(`${code}:${process.env.JWT_SECRET || ''}`).digest('hex')
