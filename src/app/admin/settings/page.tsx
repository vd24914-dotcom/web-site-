'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CheckCircle, Loader2, Save, Send, Search, ShieldCheck, AlertTriangle, Bot } from 'lucide-react'

type Status = {
  configured: boolean; hasToken: boolean; tokenMasked: string; tokenValid: boolean
  bot: { username: string; name: string } | null; source: 'db' | 'env' | 'none'; chatId: string; channelId: string
}
type Chat = { id: string; title: string; type: string }

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 28, border: '1px solid var(--border)', marginBottom: 20 }
const label: React.CSSProperties = { display: 'block', fontWeight: 600, color: 'var(--text)', marginBottom: 6, fontSize: '.875rem' }
const hint: React.CSSProperties = { color: 'var(--text-sub)', fontSize: '.8rem', marginTop: 6, lineHeight: 1.5 }

export default function SettingsPage() {
  const [st, setSt] = useState<Status | null>(null)
  const [token, setToken] = useState('')
  const [chatId, setChatId] = useState('')
  const [channelId, setChannelId] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [finding, setFinding] = useState(false)
  const [chats, setChats] = useState<Chat[] | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = () => fetch('/api/admin/telegram').then(r => r.json()).then((d: Status) => { setSt(d); setChatId(d.chatId || ''); setChannelId(d.channelId || '') }).catch(() => {})
  useEffect(() => { load() }, [])

  const post = async (body: any) => {
    const r = await fetch('/api/admin/telegram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    return { ok: r.ok, ...d }
  }

  const save = async () => {
    setSaving(true); setMsg(null)
    const d = await post({ action: 'save', token: token.trim() || undefined, chatId, channelId })
    setSaving(false)
    if (!d.ok) return setMsg({ ok: false, text: d.error || 'Не удалось сохранить' })
    setToken(''); setSt(d); setMsg({ ok: true, text: 'Сохранено. Уведомления о заявках теперь идут через этого бота' })
  }

  const test = async () => {
    setTesting(true); setMsg(null)
    const d = await post({ action: 'test' })
    setTesting(false)
    setMsg(d.ok ? { ok: true, text: 'Тестовое сообщение доставлено — проверьте Telegram' } : { ok: false, text: d.error || 'Не доставлено' })
  }

  const findChats = async () => {
    setFinding(true); setMsg(null); setChats(null)
    const d = await post({ action: 'chats', token: token.trim() || undefined })
    setFinding(false)
    if (!d.ok) return setMsg({ ok: false, text: d.error || 'Не удалось получить список' })
    setChats(d.chats || [])
    if (!d.chats?.length) setMsg({ ok: false, text: 'Бот пока не получал сообщений. Откройте бота в Telegram, нажмите /start и попробуйте снова' })
  }

  const addChat = (id: string) => {
    const ids = chatId.split(',').map(s => s.trim()).filter(Boolean)
    if (!ids.includes(id)) setChatId([...ids, id].join(', '))
  }

  return (
    <div style={{ padding: 32, maxWidth: 720 }}>
      <h1 className="font-display" style={{ fontSize: '1.8rem', color: 'var(--text)', marginBottom: 8 }}>Настройки</h1>
      <p style={{ color: 'var(--text-sub)', marginBottom: 32, fontSize: '.9rem' }}>Telegram-бот для уведомлений о заявках и кодов подтверждения</p>

      <div style={card}>
        <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><Bot size={20} /> Telegram-бот</h2>
        <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 18, lineHeight: 1.6 }}>
          Бот присылает уведомления о новых заявках и коды подтверждения для раздела «Безопасность».
        </p>

        {!st ? <div style={{ color: 'var(--pink)' }}><Loader2 size={20} className="animate-spin" /></div> : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, marginBottom: 20, fontSize: '.85rem',
              background: st.configured && st.tokenValid ? '#ecfdf5' : '#fff7ed', color: st.configured && st.tokenValid ? '#065f46' : '#9a3412' }}>
              {st.configured && st.tokenValid ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              {st.hasToken
                ? <>Бот {st.bot ? <b>@{st.bot.username}</b> : <b>{st.tokenMasked}</b>}{!st.tokenValid && ' — токен не принят Telegram'}{st.configured ? '' : ', получатель не указан'}{st.source === 'env' && ' (из переменных окружения)'}</>
                : 'Бот не подключён — уведомления не отправляются'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={label}>Токен бота</label>
                <input className="input" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)}
                  placeholder={st.hasToken ? `Сохранён: ${st.tokenMasked} — введите новый, чтобы заменить` : '123456789:AAH…'} />
                <p style={hint}>Создайте бота у <a href="https://t.me/BotFather" target="_blank" style={{ color: 'var(--pink)', fontWeight: 600 }}>@BotFather</a> командой /newbot и вставьте сюда токен. Токен хранится только на сервере.</p>
              </div>

              <div>
                <label style={label}>Chat ID получателя заявок</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="input" value={chatId} onChange={e => setChatId(e.target.value)} placeholder="123456789" style={{ flex: 1 }} />
                  <button type="button" className="ad-btn" onClick={findChats} disabled={finding || (!token.trim() && !st.hasToken)} title="Показать чаты, которые писали боту">
                    {finding ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Найти мой ID
                  </button>
                </div>
                <p style={hint}>Напишите боту <b>/start</b> в Telegram, затем нажмите «Найти мой ID». Несколько получателей — через запятую.</p>
                {chats && chats.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {chats.map(c => (
                      <button key={c.id} type="button" className="ad-btn" onClick={() => addChat(c.id)} style={{ height: 32, fontSize: '.8rem' }}>
                        {c.type === 'private' ? '👤' : c.type === 'channel' ? '📣' : '👥'} {c.title} · <span style={{ color: 'var(--text-sub)', fontWeight: 500 }}>{c.id}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label style={label}>Канал для новостей <span style={{ color: 'var(--text-sub)', fontWeight: 400 }}>(необязательно)</span></label>
                <input className="input" value={channelId} onChange={e => setChannelId(e.target.value)} placeholder="@fimushkin или -1001234567890" />
                <p style={hint}>Добавьте бота администратором канала — новости из админки будут публиковаться туда.</p>
              </div>

              {msg && (
                <div style={{ background: msg.ok ? '#ecfdf5' : '#fee2e2', color: msg.ok ? '#065f46' : '#991b1b', padding: '10px 14px', borderRadius: 10, fontSize: '.85rem' }}>{msg.text}</div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn-primary" onClick={save} disabled={saving} style={{ fontSize: '.875rem' }}>
                  {saving ? <><Loader2 size={16} className="animate-spin" /> Сохраняем…</> : <><Save size={16} /> Сохранить</>}
                </button>
                <button type="button" className="btn-outline" onClick={test} disabled={testing || !st.configured} style={{ fontSize: '.875rem' }}>
                  {testing ? <><Loader2 size={16} className="animate-spin" /> Отправляем…</> : <><Send size={16} /> Тестовое сообщение</>}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <div style={card}>
        <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><ShieldCheck size={20} /> Вход в админку</h2>
        <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 14, lineHeight: 1.6 }}>
          Email и пароль меняются в разделе «Безопасность» с подтверждением кодом из Telegram.
        </p>
        <Link href="/admin/security" className="ad-btn">Открыть «Безопасность» →</Link>
      </div>
    </div>
  )
}
