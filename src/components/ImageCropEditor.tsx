'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import { Check, X, Loader2, ZoomIn, RotateCw, Maximize2 } from 'lucide-react'

/**
 * Редактор кадра перед загрузкой: приближение, сдвиг, поворот, выбор пропорций
 * и режим «вписать целиком» (с полями). Источник — файл или ссылка на уже
 * сохранённую картинку (для повторной обрезки).
 */

export type AspectKey = '1:1' | '4:5' | '3:4' | '4:3' | '16:9' | '9:16' | 'orig'

export const ASPECTS: { key: AspectKey; label: string; ratio: number | null }[] = [
  { key: '1:1', label: '1:1', ratio: 1 },
  { key: '4:5', label: '4:5', ratio: 4 / 5 },
  { key: '3:4', label: '3:4', ratio: 3 / 4 },
  { key: '4:3', label: '4:3', ratio: 4 / 3 },
  { key: '16:9', label: '16:9', ratio: 16 / 9 },
  { key: '9:16', label: '9:16', ratio: 9 / 16 },
  { key: 'orig', label: 'Как есть', ratio: null },
]

interface Props {
  /** Файл с диска (как раньше) */
  file?: File
  /** Или ссылка на картинку, которую надо перекадрировать */
  src?: string
  /** Пропорции кадра по умолчанию */
  aspect?: AspectKey
  /** Какие пропорции предлагать; по умолчанию — все */
  aspects?: AspectKey[]
  /** Заголовок окна */
  title?: string
  /** Превью справа: карточка товара или карточка категории */
  preview?: 'product' | 'category' | 'none'
  /** Прозрачный фон за полями (для PNG-иконок), иначе белый */
  transparent?: boolean
  /** Длинная сторона итоговой картинки, px */
  outSize?: number
  onConfirm: (blob: Blob) => void
  onCancel: () => void
}

const MAX_FRAME = 320

export function ImageCropEditor({
  file, src, aspect = '1:1', aspects, title = 'Кадрируйте фото', preview = 'product',
  transparent = false, outSize = 1200, onConfirm, onCancel,
}: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [imgUrl, setImgUrl] = useState('')
  const [loadError, setLoadError] = useState('')
  const [asp, setAsp] = useState<AspectKey>(aspect)
  const [fit, setFit] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [off, setOff] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const urls = useRef<string[]>([])
  const alpha = useRef(transparent)

  const list = ASPECTS.filter((a) => !aspects || aspects.includes(a.key))

  // Загружаем исходник: файл или ссылку (через fetch, чтобы холст не «испачкался»)
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        let blob: Blob
        if (file) blob = file
        else if (src) {
          const r = await fetch(src, { mode: 'cors', cache: 'no-store' })
          if (!r.ok) throw new Error('Не удалось открыть картинку')
          blob = await r.blob()
        } else return
        alpha.current = transparent || /png|webp|gif|svg/.test(blob.type)
        const url = URL.createObjectURL(blob)
        urls.current.push(url)
        const im = new Image()
        im.onload = () => { if (!cancelled) { setImg(im); setImgUrl(url); setZoom(1); setFit(false) } }
        im.onerror = () => { if (!cancelled) setLoadError('Не удалось открыть изображение') }
        im.src = url
      } catch (e: any) {
        if (!cancelled) setLoadError(e?.message || 'Не удалось открыть картинку')
      }
    }
    load()
    return () => { cancelled = true }
  }, [file, src, transparent])

  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)) }, [])

  // Размер рамки по выбранным пропорциям
  const ratio = list.find((a) => a.key === asp)?.ratio ?? (img ? img.naturalWidth / img.naturalHeight : 1)
  const FW = ratio >= 1 ? MAX_FRAME : Math.round(MAX_FRAME * ratio)
  const FH = ratio >= 1 ? Math.round(MAX_FRAME / ratio) : MAX_FRAME

  // Базовый масштаб: «заполнить» (cover) или «вписать» (contain)
  const base = img ? (fit ? Math.min(FW / img.naturalWidth, FH / img.naturalHeight) : Math.max(FW / img.naturalWidth, FH / img.naturalHeight)) : 1
  const eff = base * zoom
  const dispW = img ? img.naturalWidth * eff : 0
  const dispH = img ? img.naturalHeight * eff : 0

  const clamp = useCallback((o: { x: number; y: number }, w = dispW, h = dispH) => ({
    x: w <= FW ? (FW - w) / 2 : Math.min(0, Math.max(FW - w, o.x)),
    y: h <= FH ? (FH - h) / 2 : Math.min(0, Math.max(FH - h, o.y)),
  }), [dispW, dispH, FW, FH])

  // При смене картинки, пропорций или режима — центрируем
  useEffect(() => {
    if (!img) return
    setOff({ x: (FW - img.naturalWidth * eff) / 2, y: (FH - img.naturalHeight * eff) / 2 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, asp, fit])

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX - off.x, y: e.clientY - off.y }
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId) } catch {}
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    setOff(clamp({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }))
  }
  const onUp = () => { drag.current = null }

  const onZoom = (z: number) => {
    if (!img) return
    const oldEff = base * zoom
    const newEff = base * z
    const cx = (FW / 2 - off.x) / oldEff
    const cy = (FH / 2 - off.y) / oldEff
    const w = img.naturalWidth * newEff
    const h = img.naturalHeight * newEff
    setZoom(z)
    setOff(clamp({ x: FW / 2 - cx * newEff, y: FH / 2 - cy * newEff }, w, h))
  }

  // Колёсико мыши — масштаб. Слушатель вешаем вручную как non-passive,
  // иначе браузер прокручивает страницу вместо зума.
  const frameRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(onZoom)
  zoomRef.current = onZoom
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const h = (e: WheelEvent) => {
      e.preventDefault()
      const cur = zoomRef.current
      cur(Math.min(5, Math.max(0.3, +((zoom) * (e.deltaY < 0 ? 1.08 : 0.93)).toFixed(3))))
    }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [zoom])

  // Поворот на 90°: перерисовываем исходник и подменяем картинку
  const rotate = async () => {
    if (!img || busy) return
    setBusy(true)
    const c = document.createElement('canvas')
    c.width = img.naturalHeight; c.height = img.naturalWidth
    const ctx = c.getContext('2d')!
    ctx.translate(c.width / 2, c.height / 2)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
    const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b as Blob), 'image/png'))
    const url = URL.createObjectURL(blob)
    urls.current.push(url)
    const im = new Image()
    im.onload = () => { setImg(im); setImgUrl(url); setBusy(false) }
    im.src = url
  }

  const apply = async () => {
    if (!img) return
    setBusy(true)
    // Итоговый холст в пропорциях рамки
    const OW = ratio >= 1 ? outSize : Math.round(outSize * ratio)
    const OH = ratio >= 1 ? Math.round(outSize / ratio) : outSize
    const k = OW / FW
    const canvas = document.createElement('canvas')
    canvas.width = OW; canvas.height = OH
    const ctx = canvas.getContext('2d')
    if (!ctx) { setBusy(false); return }
    if (!alpha.current) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, OW, OH) }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, off.x * k, off.y * k, dispW * k, dispH * k)
    const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b as Blob), 'image/webp', 0.88))
    onConfirm(blob)
  }

  const PV = 180
  const pk = PV / Math.max(FW, FH)

  const Img = ({ k = 1 }: { k?: number }) => imgUrl ? (
    <img src={imgUrl} alt="" draggable={false} style={{ position: 'absolute', left: off.x * k, top: off.y * k, width: dispW * k, height: dispH * k, maxWidth: 'none', userSelect: 'none' }} />
  ) : null

  const checker = alpha.current
    ? { backgroundImage: 'linear-gradient(45deg,#e9e4ec 25%,transparent 25%),linear-gradient(-45deg,#e9e4ec 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e9e4ec 75%),linear-gradient(-45deg,transparent 75%,#e9e4ec 75%)', backgroundSize: '16px 16px', backgroundPosition: '0 0,0 8px,8px -8px,-8px 0', backgroundColor: '#fff' }
    : { background: '#fff' }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(74,45,58,.45)', backdropFilter: 'blur(6px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflowY: 'auto' }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div style={{ background: 'var(--white)', borderRadius: 18, padding: 22, maxWidth: 720, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 className="font-display" style={{ fontSize: '1.2rem', color: 'var(--text)' }}>{title}</h3>
          <button onClick={onCancel} style={{ background: 'var(--cream-dark)', border: 'none', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={18} color="var(--text-sub)" /></button>
        </div>

        {loadError ? (
          <p style={{ color: '#ef4444', fontSize: '.9rem', margin: '10px 0 20px' }}>⚠️ {loadError}. Загрузите файл заново.</p>
        ) : (
        <>
        {/* Пропорции */}
        {list.length > 1 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {list.map((a) => (
              <button key={a.key} type="button" onClick={() => setAsp(a.key)}
                style={{ padding: '6px 12px', borderRadius: 999, fontSize: '.78rem', fontWeight: 600, cursor: 'pointer', border: '1.5px solid', borderColor: asp === a.key ? 'var(--pink)' : 'var(--border)', background: asp === a.key ? 'var(--pink)' : 'transparent', color: asp === a.key ? '#fff' : 'var(--text)' }}>
                {a.label}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
          <div>
            <div style={{ width: MAX_FRAME, height: MAX_FRAME, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div
                ref={frameRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                style={{ width: FW, height: FH, position: 'relative', overflow: 'hidden', borderRadius: 12, border: '2px solid var(--border)', touchAction: 'none', cursor: 'grab', ...checker }}
              >
                {!img && !loadError && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader2 size={22} className="animate-spin" style={{ color: 'var(--pink)' }} /></div>}
                <Img />
                <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: 'linear-gradient(rgba(0,0,0,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(0,0,0,.12) 1px,transparent 1px)', backgroundSize: `${FW / 3}px ${FH / 3}px` }} />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
              <ZoomIn size={16} color="var(--text-sub)" />
              <input type="range" min={0.3} max={5} step={0.01} value={zoom} onChange={(e) => onZoom(parseFloat(e.target.value))} style={{ flex: 1, accentColor: 'var(--pink)' }} />
              <span style={{ fontSize: '.75rem', color: 'var(--text-sub)', width: 40, textAlign: 'right' }}>{Math.round(zoom * 100)}%</span>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button type="button" onClick={rotate} disabled={!img || busy} className="btn-outline" style={{ padding: '6px 12px', fontSize: '.8rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}><RotateCw size={14} /> Повернуть</button>
              <button type="button" onClick={() => { setFit((f) => !f); setZoom(1) }} disabled={!img} className="btn-outline" style={{ padding: '6px 12px', fontSize: '.8rem', display: 'inline-flex', alignItems: 'center', gap: 6, borderColor: fit ? 'var(--pink)' : undefined, color: fit ? 'var(--pink)' : undefined }}><Maximize2 size={14} /> {fit ? 'Вписано целиком' : 'Вписать целиком'}</button>
            </div>
            <p style={{ fontSize: '.75rem', color: 'var(--text-sub)', marginTop: 8 }}>Перетаскивайте картинку, колёсиком или ползунком — масштаб.</p>
          </div>

          {preview !== 'none' && (
            <div style={{ width: PV + 24 }}>
              <div style={{ fontSize: '.75rem', color: 'var(--text-sub)', marginBottom: 8, textAlign: 'center' }}>{preview === 'product' ? 'Как в карточке товара:' : 'Как на сайте:'}</div>
              {preview === 'product' ? (
                <div className="card" style={{ width: PV + 24 }}>
                  <div style={{ width: PV + 24, height: (PV + 24) * (FH / FW), overflow: 'hidden', position: 'relative', background: '#f4f4f4' }}>
                    <Img k={(PV + 24) / FW} />
                  </div>
                  <div style={{ padding: '10px 12px 14px' }}>
                    <div style={{ fontSize: '.7rem', color: 'var(--text-sub)' }}>Категория</div>
                    <div style={{ fontWeight: 600, color: 'var(--text)', fontSize: '.85rem', margin: '2px 0 6px' }}>Название товара</div>
                    <span className="font-display" style={{ color: 'var(--pink)', fontWeight: 700 }}>350 000 so&apos;m</span>
                  </div>
                </div>
              ) : (
                <div style={{ width: PV + 24, borderRadius: 20, background: '#fff', border: '1px solid var(--border)', padding: 14, boxShadow: '0 14px 40px rgba(120,50,90,.08)' }}>
                  <div style={{ textAlign: 'center', fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>Категория</div>
                  <div style={{ width: PV - 4, height: PV - 4, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: FW * pk * 0.9, height: FH * pk * 0.9, position: 'relative', overflow: 'hidden', ...(alpha.current ? {} : { background: '#f4f4f4' }) }}>
                      <Img k={pk * 0.9} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        </>
        )}

        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <button onClick={onCancel} className="btn-outline" style={{ flex: 1 }}>Отмена</button>
          <button onClick={apply} disabled={busy || !img} className="btn-primary" style={{ flex: 1 }}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Готовим...</> : <><Check size={16} /> Применить</>}
          </button>
        </div>
      </div>
    </div>
  )
}
