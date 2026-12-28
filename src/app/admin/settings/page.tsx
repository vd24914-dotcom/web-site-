'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CheckCircle, Loader2, Save, Send, Search, ShieldCheck, AlertTriangle, Bot, Users, Trash2, UserPlus, ShoppingBag, KeyRound } from 'lucide-react'

type Recipient = { chatId: string; name: string; orders: boolean; security: boolean }
type Status = {
  configured: boolean; hasToken: boolean; tokenMasked: string; tokenValid: boolean
  bot: { username: string; name: string } | null; source: 'db' | 'env' | 'none'
  recipients: Recipient[]; ordersCount: number; securityCount: number; channelId: string
}
type Chat = { id: string; title: string; type: string }

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 28, border: '1px solid var(--border)', marginBottom: 20 }
const label: React.CSSProperties = { display: 'block', fontWeight: 600, color: 'var(--text)', marginBottom: 6, fontSize: '.875rem' }
const hint: React.CSSProperties = { color: 'var(--text-sub)', fontSize: '.8rem', marginTop: 6, lineHeight: 1.5 }
const check: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.8rem', color: 'var(--text)', cursor: 'pointer', whiteSpace: 'nowrap' }

export default function SettingsPage() {
  const [st, setSt] = useState<Status | null>(null)
  const [token, setToken] = useState('')
  const [recipients, setRecipients] = useState<Recipient[]>([])
  const [channelId, setChannelId] = useState('')
  const [newR, setNewR] = useState<Recipient>({ chatId: '', name: '', orders: true, security: true })
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState('')
  const [finding, setFinding] = useState(false)
  const [chats, setChats] = useState<Chat[] | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const apply = (d: Status) => { setSt(d); setRecipients(d.recipients || []); setChannelId(d.channelId || '') }
  useEffect(() => { fetch('/api/admin/telegram').then(r => r.json()).then(apply).catch(() => {}) }, [])

  const post = async (body: any) => {
    const r = await fetch('/api/admin/telegram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    return { ok: r.ok, ...d }
  }

  const dirty = !!st && (token.trim() !== '' || channelId !== (st.channelId || '') || JSON.stringify(recipients) !== JSON.stringify(st.recipients || []))

  const save = async () => {
    setSaving(true); setMsg(null)
    const d = await post({ action: 'save', token: token.trim() || undefined, recipients, channelId })
    setSaving(false)
    if (!d.ok) return setMsg({ ok: false, text: d.error || 'Не удалось сохранить' })
    setToken(''); apply(d); setMsg({ ok: true, text: 'Сохранено' })
  }

  const test = async (chatId?: string) => {
    if (dirty) return setMsg({ ok: false, text: 'Сначала сохраните изменения, потом отправляйте тест' })
    setTesting(chatId || 'all'); setMsg(null)
    const d = await post({ action: 'test', chatId })
    setTesting('')
    setMsg(d.ok ? { ok: true, text: chatId ? 'Тестовое сообщение доставлено' : `Доставлено всем (${d.results?.length})` } : { ok: false, text: d.error || 'Не доставлено' })
  }

  const findChats = async () => {
    setFinding(true); setMsg(null); setChats(null)
    const d = await post({ action: 'chats', token: token.trim() || undefined })
    setFinding(false)
    if (!d.ok) return setMsg({ ok: false, text: d.error || 'Не удалось получить список' })
    const fresh = (d.chats || []).filter((c: Chat) => !recipients.some(r => r.chatId === c.id))
    setChats(fresh)
    if (!fresh.length) setMsg({ ok: false, text: 'Новых чатов нет. Человек должен открыть бота в Telegram и нажать /start, затем повторите поиск' })
  }

  const addRecipient = (r: Recipient) => {
    const chatId = r.chatId.trim()
    if (!/^-?\d+$/.test(chatId)) return setMsg({ ok: false, text: 'Chat ID — это число' })
    if (recipients.some(x => x.chatId === chatId)) return setMsg({ ok: false, text: 'Этот получатель уже в списке' })
    setRecipients([...recipients, { ...r, chatId, name: r.name.trim() }])
    setNewR({ chatId: '', name: '', orders: true, security: true })
    setChats(c => c ? c.filter(x => x.id !== chatId) : c)
    setMsg(null)
  }
  const update = (i: number, patch: Partial<Recipient>) => setRecipients(recipients.map((r, j) => j === i ? { ...r, ...patch } : r))
  const remove = (i: number) => setRecipients(recipients.filter((_, j) => j !== i))

  return (
    <div style={{ padding: 32, maxWidth: 760 }}>
      <h1 className="font-display" style={{ fontSize: '1.8rem', color: 'var(--text)', marginBottom: 8 }}>Настройки</h1>
      <p style={{ color: 'var(--text-sub)', marginBottom: 32, fontSize: '.9rem' }}>Telegram-бот: кто получает заявки и коды подтверждения</p>

      {!st ? <div style={{ color: 'var(--pink)' }}><Loader2 size={20} className="animate-spin" /></div> : (
        <>
          {/* Бот */}
          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><Bot size={20} /> Бот</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, margin: '12px 0 18px', fontSize: '.85rem',
              background: st.hasToken && st.tokenValid ? '#ecfdf5' : '#fff7ed', color: st.hasToken && st.tokenValid ? '#065f46' : '#9a3412' }}>
              {st.hasToken && st.tokenValid ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              {st.hasToken
                ? <>Подключён бот {st.bot ? <b>@{st.bot.username}</b> : <b>{st.tokenMasked}</b>}{!st.tokenValid && ' — токен не принят Telegram'}{st.source === 'env' && ' (из переменных окружения)'}</>
                : 'Бот не подключён — уведомления не отправляются'}
            </div>
            <label style={label}>Токен бота</label>
            <input className="input" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)}
              placeholder={st.hasToken ? `Сохранён: ${st.tokenMasked} — введите новый, чтобы заменить` : '123456789:AAH…'} />
            <p style={hint}>Токен выдаёт <a href="https://t.me/BotFather" target="_blank" style={{ color: 'var(--pink)', fontWeight: 600 }}>@BotFather</a> (команда /mybots → бот → API Token). Хранится только на сервере.</p>
          </div>

          {/* Получатели */}
          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><Users size={20} /> Получатели ({recipients.length})</h2>
            <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 18, lineHeight: 1.6 }}>
              Каждый получатель должен сам открыть бота в Telegram и нажать <b>/start</b> — иначе Telegram не даст боту писать ему. Для каждого выберите, что присылать.
            </p>

            {recipients.length === 0 && <p style={{ ...hint, marginBottom: 12 }}>Пока никого нет. Добавьте первого получателя ниже.</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recipients.map((r, i) => (
                <div key={r.chatId} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)', flexWrap: 'wrap' }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--pink-light)', color: 'var(--pink-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 700 }}>
                    {(r.name || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <input className="input" value={r.name} onChange={e => update(i, { name: e.target.value })} placeholder="Имя (например: Вадим)" style={{ height: 34, fontSize: '.85rem', marginBottom: 4 }} />
                    <div style={{ fontSize: '.75rem', color: 'var(--text-sub)' }}>Chat ID {r.chatId}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={check}><input type="checkbox" checked={r.orders} onChange={e => update(i, { orders: e.target.checked })} /> <ShoppingBag size={13} /> Заявки</label>
                    <label style={check}><input type="checkbox" checked={r.security} onChange={e => update(i, { security: e.target.checked })} /> <KeyRound size={13} /> Коды подтверждения</label>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="panel-btn" title="Отправить тест" onClick={() => test(r.chatId)} disabled={!!testing || !st.hasToken} style={{ height: 34, padding: '0 10px' }}>
                      {testing === r.chatId ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    </button>
                    <button type="button" className="panel-btn" title="Убрать" onClick={() => remove(i)} style={{ height: 34, padding: '0 10px', color: '#b91c1c' }}><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>

            {/* Добавление */}
            <div style={{ marginTop: 18, padding: 16, borderRadius: 12, background: 'var(--cream)', border: '1px dashed var(--border)' }}>
              <div style={{ fontWeight: 600, fontSize: '.875rem', color: 'var(--text)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><UserPlus size={16} /> Добавить получателя</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'start' }}>
                <input className="input" value={newR.name} onChange={e => setNewR({ ...newR, name: e.target.value })} placeholder="Имя" />
                <input className="input" value={newR.chatId} onChange={e => setNewR({ ...newR, chatId: e.target.value.replace(/[^\d-]/g, '') })} placeholder="Chat ID" />
                <button type="button" className="panel-btn primary" onClick={() => addRecipient(newR)} disabled={!newR.chatId} style={{ height: 46 }}><UserPlus size={16} /> Добавить</button>
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={check}><input type="checkbox" checked={newR.orders} onChange={e => setNewR({ ...newR, orders: e.target.checked })} /> Заявки</label>
                <label style={check}><input type="checkbox" checked={newR.security} onChange={e => setNewR({ ...newR, security: e.target.checked })} /> Коды подтверждения</label>
                <button type="button" className="panel-btn" onClick={findChats} disabled={finding || (!token.trim() && !st.hasToken)} style={{ marginLeft: 'auto', height: 34 }}>
                  {finding ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Кто написал боту
                </button>
              </div>
              <p style={hint}>Не знаете Chat ID? Пусть человек напишет боту /start, затем нажмите «Кто написал боту» и выберите его из списка.</p>
              {chats && chats.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  {chats.map(c => (
                    <button key={c.id} type="button" className="panel-btn" onClick={() => addRecipient({ chatId: c.id, name: c.type === 'private' ? c.title.replace(/^@/, '') : c.title, orders: newR.orders, security: newR.security })} style={{ height: 32, fontSize: '.8rem' }}>
                      {c.type === 'private' ? '👤' : c.type === 'channel' ? '📣' : '👥'} {c.title} · <span style={{ color: 'var(--text-sub)', fontWeight: 500 }}>{c.id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Канал */}
          <div style={card}>
            <label style={label}>Канал для новостей <span style={{ color: 'var(--text-sub)', fontWeight: 400 }}>(необязательно)</span></label>
            <input className="input" value={channelId} onChange={e => setChannelId(e.target.value)} placeholder="@fimushkin или -1001234567890" />
            <p style={hint}>Добавьте бота администратором канала — новости из админки будут публиковаться туда.</p>
          </div>

          {msg && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: msg.ok ? '#ecfdf5' : '#fee2e2', color: msg.ok ? '#065f46' : '#991b1b', padding: '10px 14px', borderRadius: 10, fontSize: '.85rem', marginBottom: 16 }}>
              {msg.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />} {msg.text}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 28 }}>
            <button type="button" className="btn-primary" onClick={save} disabled={saving || !dirty} style={{ fontSize: '.875rem' }}>
              {saving ? <><Loader2 size={16} className="animate-spin" /> Сохраняем…</> : <><Save size={16} /> {dirty ? 'Сохранить изменения' : 'Всё сохранено'}</>}
            </button>
            <button type="button" className="btn-outline" onClick={() => test()} disabled={!!testing || !st.configured} style={{ fontSize: '.875rem' }}>
              {testing === 'all' ? <><Loader2 size={16} className="animate-spin" /> Отправляем…</> : <><Send size={16} /> Тест всем получателям</>}
            </button>
          </div>

          <div style={card}>
            <h2 style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><ShieldCheck size={20} /> Вход в админку</h2>
            <p style={{ color: 'var(--text-sub)', fontSize: '.875rem', marginBottom: 14, lineHeight: 1.6 }}>
              Email и пароль меняются в разделе «Безопасность». Код подтверждения приходит получателям с галочкой «Коды подтверждения».
            </p>
            <Link href="/admin/security" className="panel-btn">Открыть «Безопасность» →</Link>
          </div>
        </>
      )}
    </div>
  )
}
