export function cn(...c: any[]) { return c.filter(Boolean).join(' ') }
export function formatPrice(p: number) {
  return new Intl.NumberFormat('uz-UZ').format(p) + ' so\'m'
}
export function parseJSON(s: string, fb: any = []) {
  try { return JSON.parse(s) } catch { return fb }
}

// Старое хранилище картинок (аккаунт заблокирован) — ссылки на него битые.
// Считаем их отсутствующими: сайт покажет эмодзи/заглушку, а в админке — просьбу загрузить новую.
export const DEAD_IMAGE_HOSTS = ['t3pf7jyoxreoq75r.public.blob.vercel-storage.com']
export function isDeadImage(url?: string | null): boolean {
  return !!url && DEAD_IMAGE_HOSTS.some((h) => url.includes(h))
}
export function liveImage(url?: string | null): string | undefined {
  return url && !isDeadImage(url) ? url : undefined
}
export function liveImages(list: unknown): string[] {
  return (Array.isArray(list) ? list : []).filter((u): u is string => typeof u === 'string' && !!u && !isDeadImage(u))
}
/** Картинки товара из JSON-поля без битых ссылок. */
export function parseImages(s?: string | null): string[] {
  return liveImages(parseJSON(s || '[]'))
}
