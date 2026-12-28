import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { put } from '@vercel/blob'
import { revalidatePath } from 'next/cache'

// Импорт контента (категории, товары, настройки, новости) из JSON-бэкапа
// в формате backup.js / restore.js с сохранением id и slug.
// Опция migrateImages: картинки со старого хранилища (oldHosts) скачиваются
// и перекладываются в Blob этого проекта, ссылки в данных заменяются.
// Доступ: сессия админа или ?secret=JWT_SECRET.
export const maxDuration = 300

type Backup = {
  categories?: any[]
  products?: any[]
  siteSettings?: { key: string; value: string }[]
  news?: any[]
}

// Убираем служебные поля; createdAt сохраняем (от него зависит порядок товаров на сайте)
const strip = (o: any) => {
  const { updatedAt, category, ...rest } = o || {}
  const created = toDate(rest.createdAt)
  if (created) rest.createdAt = created; else delete rest.createdAt
  return rest
}
const toDate = (v: any) => {
  if (!v) return undefined
  const s = String(v).replace(/^\$D/, '')
  const d = new Date(s)
  return isNaN(d.getTime()) ? undefined : d
}
const asJsonString = (v: any, def = '[]') => (v == null ? def : typeof v === 'string' ? v : JSON.stringify(v))

export async function POST(req: NextRequest) {
  const secret = req.nextUrl.searchParams.get('secret')
  const bySecret = !!process.env.JWT_SECRET && secret === process.env.JWT_SECRET
  if (!bySecret && !(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const data: Backup = body.data || body
  const migrateImages: boolean = !!body.migrateImages
  const oldHosts: string[] = Array.isArray(body.oldHosts) ? body.oldHosts : []
  const log: string[] = []

  // Перенос одной картинки в новый Blob; при ошибке оставляем старую ссылку
  const urlMap = new Map<string, string>()
  const moveImage = async (url: string): Promise<string> => {
    if (!migrateImages || typeof url !== 'string' || !url.startsWith('http')) return url
    try {
      const u = new URL(url)
      if (oldHosts.length && !oldHosts.includes(u.hostname)) return url
      if (urlMap.has(url)) return urlMap.get(url)!
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const type = res.headers.get('content-type') || 'image/webp'
      const buf = Buffer.from(await res.arrayBuffer())
      const name = u.pathname.replace(/^\//, '') || `products/${Date.now()}.webp`
      const blob = await put(name, buf, { access: 'public', contentType: type, addRandomSuffix: false })
      urlMap.set(url, blob.url)
      return blob.url
    } catch (e: any) {
      log.push(`image skipped ${url}: ${e?.message || e}`)
      return url
    }
  }
  const moveImageList = async (raw: any): Promise<string> => {
    let list: any[] = []
    try { list = Array.isArray(raw) ? raw : JSON.parse(raw || '[]') } catch { list = [] }
    const out: any[] = []
    for (const item of list) out.push(typeof item === 'string' ? await moveImage(item) : item)
    return JSON.stringify(out)
  }
  const isImageValue = (v: string) => /^https?:\/\/\S+\.(webp|jpe?g|png|gif|avif|svg)(\?.*)?$/i.test(v) || /blob\.vercel-storage\.com/.test(v)

  let counts = { categories: 0, products: 0, siteSettings: 0, news: 0, images: 0 }

  for (const c of data.categories || []) {
    const r = strip(c)
    if (r.icon) r.icon = await moveImage(r.icon)
    const { id, ...rest } = r
    await prisma.category.upsert({ where: { id }, update: rest, create: { id, ...rest } })
    counts.categories++
  }

  for (const p of data.products || []) {
    const r = strip(p)
    r.images = await moveImageList(r.images)
    r.colors = asJsonString(r.colors)
    r.sizes = asJsonString(r.sizes)
    r.featuredAt = toDate(r.featuredAt) ?? null
    const { id, ...rest } = r
    await prisma.product.upsert({ where: { id }, update: rest, create: { id, ...rest } })
    counts.products++
  }

  for (const s of data.siteSettings || []) {
    if (!s?.key) continue
    let value = String(s.value ?? '')
    if (isImageValue(value)) value = await moveImage(value)
    await prisma.siteSettings.upsert({ where: { key: s.key }, update: { value }, create: { key: s.key, value } })
    counts.siteSettings++
  }

  for (const n of data.news || []) {
    const r = strip(n)
    if (r.image) r.image = await moveImage(r.image)
    const { id, ...rest } = r
    await prisma.news.upsert({ where: { id }, update: rest, create: { id, ...rest } }).catch((e: any) => log.push(`news ${id}: ${e?.message}`))
    counts.news++
  }
  counts.images = urlMap.size

  // После вставки с явными id сдвигаем последовательности, иначе новые записи из админки упрутся в дубликаты id
  for (const table of ['Category', 'Product', 'News', 'Order', 'Admin']) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`
    ).catch((e: any) => log.push(`sequence ${table}: ${e?.message}`))
  }

  revalidatePath('/'); revalidatePath('/catalog'); revalidatePath('/sale'); revalidatePath('/news'); revalidatePath('/product/[slug]', 'page')
  return NextResponse.json({ success: true, counts, log })
}
