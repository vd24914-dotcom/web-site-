'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ShieldCheck, Loader2, Send, KeyRound, Mail, AlertTriangle, CheckCircle, Eye, EyeOff } from 'lucide-react'

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 28, border: '1px solid var(--border)', marginBottom: 20 }
const label: React.CSSProperties = { display: 'block', fontWeight: 600, color: 'var(--text)', marginBottom: 6, fontSize: '.875rem' }
const hint: React.CSSProperties = { color: 'var(--text-sub)', fontSize: '.8rem', marginTop: 6, lineHeight: 1.5 }

export default function SecurityPage() {
  const [info, setInfo] = useState<{ email: string; telegramReady: boolean } | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPassword2, setNewPassword2] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [code, setCode] = useState('')
  const [show, setShow] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentIn, setSentIn] = useState(0) // секунд до повторной отправки
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => { fetch('/api/admin/security').then(r => r.json()).then(setInfo).catch(() => {}) }, [])
  useEffect(() => { if (sentIn <= 0) return; const t = setTimeout(() => setSentIn(s => s - 1), 1000); return () => clearTimeout(t) }, [sentIn])

  const requestCode = async () => {
    setSending(true); setMsg(null)
    const r = await fetch('/api/admin/security/request-code', { method: 'POST' })
    const d = await r.json().catch(() => ({}))
    setSending(false)
    if (!r.ok) return setMsg({ ok: false, text: d.error || 'Не удалось отправить код' })
    setSentIn(60); setMsg({ ok: true, text: 'Код отправлен в Telegram. Он действует 10 минут' })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    if (!newEmail && !newPassword) return setMsg({ ok: false, text: 'Укажите новый email и/или новый пароль' })
    if (newPassword && newPassword !== newPassword2) return setMsg({ ok: false, text: 'Пароли не совпадают' })
    if (newPassword && newPassword.length < 8) return setMsg({ ok: false, text: 'Пароль должен быть не короче 8 символов' })
    if (info?.telegramReady && code.replace(/\D/g, '').length !== 6) return setMsg({ ok: false, text: 'Введите 6-значный код из Telegram' })
    setSaving(true)
    const r = await fetch('/api/admin/security', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newEmail, newPassword, code }) })
    const d = await r.json().catch(() => ({}))
    setSaving(false)
    if (!r.ok) return setMsg({ ok: false, text: d.error || 'Не удалось сохранить' })
    setInfo(i => i ? { ...i, email: d.email } : i)
    setNewEmail(''); setNewPassword(''); setNewPassword2(''); setCurrentPassword(''); setCode('')
    const what = [d.changed?.email ? 'email' : '', d.changed?.password ? 'пароль' : ''].filter(Boolean).join(' и ')
    setMsg({ ok: true, text: `Готово: ${what} изменён${what.includes(' и ') ? 'ы' : ''}. Используйте новые данные при следующем входе` })
  }

  return (
    <div style={{ padding: 32, maxWidth: 720 }}>
      <h1 className="font-display" style={{ fontSize: '1.8rem', color: 'var(--text)', marginBottom: 8 }}>Безопасность</h1>
      <p style={{ color: 'var(--text-sub)', marginBottom: 32, fontSize: '.9rem' }}>Смена email и пароля для входа в админку</p>

      {!info ? <div style={{ color: 'var(--pink)' }}><Loader2 size={20} className="animate-spin" /></div> : (
        <form onSubmit={submit}>
          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><ShieldCheck size={20} /> Данные входа</h2>
            <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 18 }}>Сейчас вход по email <b style={{ color: 'var(--text)' }}>{info.email}</b></p>

            {!info.telegramReady && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: '#fff7ed', color: '#9a3412', padding: '12px 14px', borderRadius: 10, fontSize: '.85rem', marginBottom: 18, lineHeight: 1.5 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>Telegram-бот не подключён, поэтому смена защищена только текущим паролем. Рекомендуем <Link href="/admin/settings" style={{ color: 'var(--pink-dark)', fontWeight: 600 }}>подключить бота</Link> — тогда для смены потребуется код подтверждения.</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={label}><Mail size={14} style={{ verticalAlign: -2 }} /> Новый email <span style={{ color: 'var(--text-sub)', fontWeight: 400 }}>(оставьте пустым, если не меняете)</span></label>
                <input className="input" type="email" autoComplete="off" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder={info.email} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={label}><KeyRound size={14} style={{ verticalAlign: -2 }} /> Новый пароль</label>
                  <div style={{ position: 'relative' }}>
                    <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Минимум 8 символов" style={{ paddingRight: 40 }} />
                    <button type="button" onClick={() => setShow(s => !s)} aria-label="Показать пароль" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', border: 0, background: 'transparent', color: 'var(--text-sub)', cursor: 'pointer' }}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  </div>
                </div>
                <div>
                  <label style={label}>Повторите пароль</label>
                  <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={newPassword2} onChange={e => setNewPassword2(e.target.value)} placeholder="Ещё раз" />
                </div>
              </div>
            </div>
          </div>

          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>Подтверждение</h2>
            <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 18, lineHeight: 1.6 }}>
              {info.telegramReady ? 'Введите текущий пароль и код, который бот пришлёт в Telegram.' : 'Введите текущий пароль.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={label}>Текущий пароль</label>
                <input className="input" type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="••••••••" />
              </div>
              {info.telegramReady && (
                <div>
                  <label style={label}>Код из Telegram</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input className="input" inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" style={{ flex: 1, letterSpacing: '.2em', fontWeight: 600 }} />
                    <button type="button" className="ad-btn" onClick={requestCode} disabled={sending || sentIn > 0}>
                      {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {sentIn > 0 ? `Повторно через ${sentIn} с` : 'Получить код'}
                    </button>
                  </div>
                  <p style={hint}>Код придёт в чат, указанный в настройках Telegram. Действует 10 минут.</p>
                </div>
              )}

              {msg && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: msg.ok ? '#ecfdf5' : '#fee2e2', color: msg.ok ? '#065f46' : '#991b1b', padding: '10px 14px', borderRadius: 10, fontSize: '.85rem' }}>
                  {msg.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />} {msg.text}
                </div>
              )}

              <button type="submit" className="btn-primary" disabled={saving} style={{ fontSize: '.875rem', alignSelf: 'flex-start' }}>
                {saving ? <><Loader2 size={16} className="animate-spin" /> Сохраняем…</> : <><ShieldCheck size={16} /> Сохранить изменения</>}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
