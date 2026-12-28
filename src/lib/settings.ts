import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import { isDeadImage } from '@/lib/utils'

/**
 * Все настройки сайта (тексты, картинки, контакты). Один запрос к базе на рендер.
 * Ссылки на старое заблокированное хранилище отбрасываются — страницы показывают
 * стандартные значения (эмодзи, иконки), пока в админке не загрузят новые картинки.
 */
export const getSettings = cache(async (): Promise<Record<string, string>> => {
  const rows = await prisma.siteSettings.findMany().catch(() => [])
  const out: Record<string, string> = {}
  for (const r of rows as { key: string; value: string }[]) {
    if (isDeadImage(r.value)) continue
    if (r.key === 'reels' && r.value.includes('t3pf7jyoxreoq75r')) {
      try {
        const list = JSON.parse(r.value)
        out[r.key] = JSON.stringify(Array.isArray(list) ? list.map((x: any) => (isDeadImage(x?.cover) ? { ...x, cover: undefined } : x)) : list)
      } catch { out[r.key] = r.value }
      continue
    }
    out[r.key] = r.value
  }
  return out
})
