'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ShieldCheck, Loader2, Send, KeyRound, Mail, AlertTriangle, CheckCircle, Eye, EyeOff, Lock } from 'lucide-react'

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 28, border: '1px solid var(--border)', marginBottom: 20 }
const label: React.CSSProperties = { display: 'block', fontWeight: 600, color: 'var(--text)', marginBottom: 6, fontSize: '.875rem' }
const hint: React.CSSProperties = { color: 'var(--text-sub)', fontSize: '.8rem', marginTop: 6, lineHeight: 1.5 }
const stepBadge = (n: number, done: boolean): React.CSSProperties => ({ width: 26, height: 26, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '.8rem', fontWeight: 700, flexShrink: 0, background: done ? 'var(--green, #16a34a)' : 'var(--pink-light)', color: done ? '#fff' : 'var(--pink-dark)' })

export default function SecurityPage() {
  const [info, setInfo] = useState<{ email: string; telegramReady: boolean } | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPassword2, setNewPassword2] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [code, setCode] = useState('')
  const [show, setShow] = useState(false)
  const [sending, setSending] = useState(false)
  const [codeSent, setCodeSent] = useState<string[] | null>(null) // кому отправлен код
  const [sentIn, setSentIn] = useState(0)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => { fetch('/api/admin/security').then(r => r.json()).then(setInfo).catch(() => {}) }, [])
  useEffect(() => { if (sentIn <= 0) return; const t = setTimeout(() => setSentIn(s => s - 1), 1000); return () => clearTimeout(t) }, [sentIn])

  const validateNew = () => {
    if (!newEmail && !newPassword) return 'Укажите новый email и/или новый пароль'
    if (newPassword && newPassword.length < 8) return 'Новый пароль должен быть не короче 8 символов'
    if (newPassword && newPassword !== newPassword2) return 'Новые пароли не совпадают'
    return null
  }

  // Шаг 2: проверить текущий пароль и отправить код в Telegram
  const confirmPassword = async () => {
    setMsg(null)
    const v = validateNew(); if (v) return setMsg({ ok: false, text: v })
    if (!currentPassword) return setMsg({ ok: false, text: 'Введите текущий пароль' })
    setSending(true)
    const r = await fetch('/api/admin/security/request-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword }) })
    const d = await r.json().catch(() => ({}))
    setSending(false)
    if (!r.ok) return setMsg({ ok: false, text: d.error || 'Не удалось отправить код' })
    setCodeSent(d.recipients || []); setSentIn(60); setCode('')
    setMsg({ ok: true, text: `Пароль подтверждён. Код отправлен в Telegram${d.recipients?.length ? ` (${d.recipients.join(', ')})` : ''} — введите его и нажмите «Сохранить»` })
  }

  // Шаг 3: сохранить
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    const v = validateNew(); if (v) return setMsg({ ok: false, text: v })
    if (!currentPassword) return setMsg({ ok: false, text: 'Введите текущий пароль' })
    if (info?.telegramReady && code.length !== 6) return setMsg({ ok: false, text: 'Введите 6-значный код из Telegram' })
    setSaving(true)
    const r = await fetch('/api/admin/security', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newEmail, newPassword, code }) })
    const d = await r.json().catch(() => ({}))
    setSaving(false)
    if (!r.ok) return setMsg({ ok: false, text: d.error || 'Не удалось сохранить' })
    setInfo(i => i ? { ...i, email: d.email } : i)
    setNewEmail(''); setNewPassword(''); setNewPassword2(''); setCurrentPassword(''); setCode(''); setCodeSent(null); setSentIn(0)
    const what = [d.changed?.email ? 'email' : '', d.changed?.password ? 'пароль' : ''].filter(Boolean).join(' и ')
    setMsg({ ok: true, text: `Готово: ${what} изменён${what.includes(' и ') ? 'ы' : ''}. При следующем входе используйте новые данные` })
  }

  const needCode = !!info?.telegramReady
  const canSave = !needCode || (codeSent !== null && code.length === 6)

  return (
    <div style={{ padding: 32, maxWidth: 720 }}>
      <h1 className="font-display" style={{ fontSize: '1.8rem', color: 'var(--text)', marginBottom: 8 }}>Безопасность</h1>
      <p style={{ color: 'var(--text-sub)', marginBottom: 32, fontSize: '.9rem' }}>Смена email и пароля для входа в админку</p>

      {!info ? <div style={{ color: 'var(--pink)' }}><Loader2 size={20} className="animate-spin" /></div> : (
        <form onSubmit={save}>
          {/* Шаг 1 */}
          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}><span style={stepBadge(1, false)}>1</span> Новые данные входа</h2>
            <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 18 }}>Сейчас вход по email <b style={{ color: 'var(--text)' }}>{info.email}</b>. Заполните только то, что меняете.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={label}><Mail size={14} style={{ verticalAlign: -2 }} /> Новый email</label>
                <input className="input" type="email" autoComplete="off" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="Оставьте пустым, если не меняете" />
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

          {/* Шаг 2 */}
          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}><span style={stepBadge(2, codeSent !== null)}>{codeSent !== null ? '✓' : '2'}</span> Подтвердите текущий пароль</h2>
            <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 18, lineHeight: 1.6 }}>
              {needCode ? 'Введите текущий пароль и нажмите кнопку — бот пришлёт код подтверждения в Telegram.' : 'Введите текущий пароль.'}
            </p>
            {!needCode && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: '#fff7ed', color: '#9a3412', padding: '12px 14px', borderRadius: 10, fontSize: '.85rem', marginBottom: 18, lineHeight: 1.5 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>Telegram-бот не подключён, смена защищена только текущим паролем. <Link href="/admin/settings" style={{ color: 'var(--pink-dark)', fontWeight: 600 }}>Подключите бота</Link>, чтобы требовался код.</span>
              </div>
            )}
            <label style={label}><Lock size={14} style={{ verticalAlign: -2 }} /> Текущий пароль</label>
            <input className="input" type="password" autoComplete="current-password" required value={currentPassword} onChange={e => { setCurrentPassword(e.target.value) }} placeholder="••••••••" />
            {needCode && (
              <button type="button" className="btn-primary" onClick={confirmPassword} disabled={sending || sentIn > 0 || !currentPassword} style={{ fontSize: '.875rem', marginTop: 14, width: '100%', justifyContent: 'center' }}>
                {sending ? <><Loader2 size={16} className="animate-spin" /> Проверяем и отправляем…</>
                  : sentIn > 0 ? <><CheckCircle size={16} /> Код отправлен · повторно через {sentIn} с</>
                  : <><Send size={16} /> {codeSent !== null ? 'Отправить код ещё раз' : 'Подтвердить пароль и получить код'}</>}
              </button>
            )}
          </div>

          {/* Шаг 3 */}
          <div style={{ ...card, opacity: needCode && codeSent === null ? 0.55 : 1 }}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}><span style={stepBadge(3, false)}>3</span> {needCode ? 'Введите код и сохраните' : 'Сохраните'}</h2>
            {needCode && (
              <div style={{ marginTop: 14 }}>
                <label style={label}>Код из Telegram</label>
                <input className="input" inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" disabled={codeSent === null} style={{ letterSpacing: '.3em', fontWeight: 700, fontSize: '1.1rem', textAlign: 'center' }} />
                <p style={hint}>{codeSent === null ? 'Поле откроется после подтверждения пароля на шаге 2.' : `Код действует 10 минут. Отправлен: ${codeSent.join(', ') || 'получателям из настроек'}.`}</p>
              </div>
            )}

            {msg && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, background: msg.ok ? '#ecfdf5' : '#fee2e2', color: msg.ok ? '#065f46' : '#991b1b', padding: '10px 14px', borderRadius: 10, fontSize: '.85rem' }}>
                {msg.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />} {msg.text}
              </div>
            )}

            <button type="submit" className="btn-primary" disabled={saving || !canSave} style={{ fontSize: '.875rem', marginTop: 16, width: '100%', justifyContent: 'center' }}>
              {saving ? <><Loader2 size={16} className="animate-spin" /> Сохраняем…</> : <><ShieldCheck size={16} /> Сохранить изменения</>}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
