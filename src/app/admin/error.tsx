'use client'
import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'

/**
 * Если страница админки упала с ошибкой — вместо пустого экрана показываем,
 * что случилось, и кнопку перезагрузки. Чаще всего помогает обновление
 * страницы: после выкладки новой версии в браузере остаётся старый код.
 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  const stale = /chunk|Loading|import|dynamically imported module/i.test(error?.message || '')
  return (
    <div style={{ maxWidth: 560, margin: '40px auto', background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: 24 }}>
      <h2 style={{ fontSize: '1.15rem', color: 'var(--text)', marginBottom: 8 }}>Страница не загрузилась</h2>
      <p style={{ color: 'var(--text-sub)', fontSize: '.9rem', lineHeight: 1.5, marginBottom: 16 }}>
        {stale
          ? 'Похоже, в браузере осталась старая версия админки. Обновите страницу (Ctrl+F5 / Cmd+Shift+R).'
          : 'Попробуйте обновить страницу. Если ошибка повторяется — напишите, что было на экране.'}
      </p>
      <pre style={{ fontSize: '.72rem', color: '#9a4a63', background: '#fff5f8', padding: 10, borderRadius: 8, overflow: 'auto', marginBottom: 16 }}>{error?.message || 'Unknown error'}</pre>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn-primary" onClick={() => location.reload()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><RefreshCw size={16} /> Обновить страницу</button>
        <button type="button" className="btn-outline" onClick={reset}>Попробовать ещё раз</button>
      </div>
    </div>
  )
}
