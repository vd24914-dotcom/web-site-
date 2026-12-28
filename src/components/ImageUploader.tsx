'use client'
import { useState, useRef } from 'react'
import { Upload, X, Loader2, Image as ImageIcon, CheckCircle, Crop } from 'lucide-react'
import { resizeImageToBlob } from '@/lib/image'
import { isDeadImage } from '@/lib/utils'
import { ImageCropEditor, type AspectKey } from '@/components/ImageCropEditor'

interface Props {
  value?: string
  onChange: (url: string) => void
  label?: string
  hint?: string
  /** Пропорции кадра по умолчанию в редакторе */
  aspect?: AspectKey
  /** Какие пропорции предлагать */
  aspects?: AspectKey[]
  /** Превью в редакторе */
  preview?: 'product' | 'category' | 'none'
  /** Прозрачный фон за полями (иконки PNG) */
  transparent?: boolean
  /** Грузить сразу без редактора (например, для логотипа SVG) */
  noEditor?: boolean
}

export function ImageUploader({ value, onChange, label, hint, aspect = 'orig', aspects, preview = 'none', transparent, noEditor }: Props) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [broken, setBroken] = useState(false)
  const [edit, setEdit] = useState<{ file?: File; src?: string } | null>(null)
  const dead = !!value && (broken || isDeadImage(value))
  const inputRef = useRef<HTMLInputElement>(null)

  const send = async (blob: Blob, name = 'photo.webp') => {
    setUploading(true); setError(''); setSuccess(false)
    try {
      const fd = new FormData()
      fd.append('file', blob, name)
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Ошибка загрузки')
      setBroken(false)
      onChange(data.url)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 2000)
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки')
    }
    setUploading(false)
  }

  const pick = (file: File) => {
    setError('')
    if (!file.type.startsWith('image/')) { setError('Это не изображение'); return }
    if (file.size > 25 * 1024 * 1024) { setError('Файл слишком большой (макс. 25MB)'); return }
    // SVG не кадрируем — грузим как есть
    if (noEditor || file.type === 'image/svg+xml') {
      resizeImageToBlob(file).then((b) => send(b, file.type === 'image/svg+xml' ? 'image.svg' : 'photo.webp'))
      return
    }
    setEdit({ file })
    if (inputRef.current) inputRef.current.value = ''
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) pick(file)
  }

  const canRecrop = !!value && !dead && !/\.svg(\?|$)/i.test(value)

  return (
    <div>
      {label && <label style={{ display: 'block', fontWeight: 500, color: 'var(--text)', marginBottom: 8, fontSize: '.875rem' }}>{label}</label>}

      {/* Preview */}
      {value && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            {dead ? (
              <div style={{ width: 120, height: 120, borderRadius: 12, border: '2px dashed #f59e0b', background: '#fffbeb', color: '#92400e', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10, textAlign: 'center', fontSize: '.72rem', lineHeight: 1.3 }}>
                <ImageIcon size={22} />
                Старая картинка недоступна — загрузите новую
              </div>
            ) : (
              <img src={value} alt="Preview" onError={() => setBroken(true)} style={{ width: 120, height: 120, objectFit: 'contain', borderRadius: 12, border: '2px solid var(--border)', display: 'block', background: 'repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0 0 / 16px 16px' }} />
            )}
            <button type="button" onClick={() => onChange('')} title="Убрать картинку"
              style={{ position: 'absolute', top: -8, right: -8, background: '#ef4444', border: 'none', borderRadius: '50%', width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'white' }}>
              <X size={12} />
            </button>
          </div>
          {canRecrop && (
            <button type="button" onClick={() => setEdit({ src: value })} disabled={uploading} className="btn-outline"
              style={{ padding: '8px 12px', fontSize: '.8rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Crop size={14} /> Обрезать / изменить размер
            </button>
          )}
        </div>
      )}

      {/* Drop zone */}
      <div
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => !uploading && inputRef.current?.click()}
        style={{ border: `2px dashed ${uploading ? 'var(--pink)' : 'var(--border)'}`, borderRadius: 12, padding: '20px 16px', textAlign: 'center', cursor: uploading ? 'wait' : 'pointer', transition: 'all .2s', background: uploading ? 'rgba(200,132,122,.05)' : 'transparent' }}
        onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--pink)')}
        onMouseLeave={(e) => !uploading && (e.currentTarget.style.borderColor = 'var(--border)')}
      >
        <input ref={inputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/svg+xml"
          style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
        {uploading ? (
          <><Loader2 size={24} className="animate-spin" style={{ color: 'var(--pink)', margin: '0 auto 8px' }} /><p style={{ color: 'var(--pink)', fontSize: '.85rem' }}>Загружаем...</p></>
        ) : success ? (
          <><CheckCircle size={24} style={{ color: 'var(--green)', margin: '0 auto 8px' }} /><p style={{ color: 'var(--green)', fontSize: '.85rem', fontWeight: 600 }}>Загружено!</p></>
        ) : (
          <>
            <Upload size={24} style={{ color: 'var(--text-sub)', margin: '0 auto 8px' }} />
            <p style={{ color: 'var(--text)', fontSize: '.875rem', fontWeight: 500, marginBottom: 4 }}>{value ? 'Нажмите, чтобы заменить картинку' : 'Нажмите или перетащите файл'}</p>
            <p style={{ color: 'var(--text-sub)', fontSize: '.78rem' }}>JPG, PNG, WebP, SVG — любой размер. Перед загрузкой можно обрезать и подогнать.</p>
          </>
        )}
      </div>

      {error && <p style={{ color: '#ef4444', fontSize: '.8rem', marginTop: 6 }}>⚠️ {error}</p>}
      {hint && <p style={{ color: 'var(--text-sub)', fontSize: '.78rem', marginTop: 6 }}>{hint}</p>}

      {edit && (
        <ImageCropEditor
          file={edit.file} src={edit.src}
          aspect={aspect} aspects={aspects} preview={preview} transparent={transparent}
          title={edit.src ? 'Обрезка картинки' : 'Кадрируйте картинку'}
          onConfirm={(b) => { setEdit(null); send(b) }}
          onCancel={() => setEdit(null)}
        />
      )}
    </div>
  )
}
