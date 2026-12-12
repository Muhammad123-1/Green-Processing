'use client'

/**
 * The warehouse side: «Give to the shop / kitchen» — one document at the moment of each handover — with the
 * day's documents, the shop's claims to confirm and the differences that wait for an explanation.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, ArrowUpRight, Ban, CheckCircle2, Clock, FileText, Loader2, MessageSquare, Send, XCircle } from 'lucide-react'
import { Badge, SectionCard, type Tone } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { groupsForField, materialName, parseQty, validReason } from '@/lib/chainControl'
import { deskProductName } from '@/lib/productionDesk'
import ChainModal from './ChainModal'
import { BTN, INPUT, NOTE_RED, api, fmtQty, hhmm, minutesText, newKey, sideName, useNow, usePolled, type ChainCase, type ChainDoc, type ChainMeta } from './chainClient'

const STATUS_VIEW: Record<string, { tone: Tone; icon: typeof Clock; uz: string; ru: string }> = {
  IN_TRANSIT: { tone: 'amber', icon: Clock, uz: 'Kutilmoqda', ru: 'Ожидает' },
  CLAIMED: { tone: 'indigo', icon: AlertTriangle, uz: 'Sklad tasdiqlasin', ru: 'Подтвердит склад' },
  ACCEPTED: { tone: 'emerald', icon: CheckCircle2, uz: 'Qabul qilindi', ru: 'Принято' },
  DISCREPANCY: { tone: 'red', icon: AlertTriangle, uz: 'Farq bor', ru: 'Расхождение' },
  REJECTED: { tone: 'red', icon: XCircle, uz: 'Rad etildi', ru: 'Отказ' },
  CANCELLED: { tone: 'slate', icon: Ban, uz: 'Bekor qilindi', ru: 'Отменено' },
}

type Ask = { kind: 'cancel' | 'dispute' | 'confirm'; doc: ChainDoc } | { kind: 'explain'; case: ChainCase }

/** One list of documents; used for today here and for a past day from the issues table. */
export function DocumentList({ docs, action }: { docs: ChainDoc[]; action?: (d: ChainDoc, waited: number) => React.ReactNode }) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const now = useNow()
  return (
    <ul className="divide-y divide-slate-100 dark:divide-dark-800">
      {docs.map((d) => {
        const v = STATUS_VIEW[d.status] ?? STATUS_VIEW.IN_TRANSIT
        const waited = Math.max(0, Math.round((now - new Date(d.createdAt).getTime()) / 60_000))
        const late = d.status === 'IN_TRANSIT' && d.dueAt != null && new Date(d.dueAt).getTime() < now
        return (
          <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm sm:px-5">
            <span className="w-12 text-slate-400">{hhmm(d.createdAt)}</span>
            <span className="min-w-[160px] flex-1">
              <b className="text-slate-900 dark:text-white">{materialName(d.expenseField, d.product.name, lang === 'ru')}</b> → {sideName(d.receiverRole, formatDual)}
              <span className="block text-xs text-slate-400">
                {d.transferNumber}
                {d.cancelReason ? ` · ${d.cancelReason}` : d.discrepancyReason ? ` · ${d.discrepancyReason}` : ''}
              </span>
            </span>
            <span className="text-right font-bold text-slate-900 dark:text-white">
              {fmtQty(d.issuedQuantity)} {formatUnit(d.issuedUnit)}
              {['ACCEPTED', 'DISCREPANCY'].includes(d.status) && d.receivedQuantity !== d.issuedQuantity && (
                <span className="block text-xs font-semibold text-red-600">
                  {formatDual('olindi', 'получено')} {fmtQty(d.receivedQuantity)}
                </span>
              )}
            </span>
            <Badge tone={late ? 'red' : v.tone} icon={v.icon}>
              {formatDual(v.uz, v.ru)}
              {d.status === 'IN_TRANSIT' && ` · ${minutesText(waited, formatDual)}`}
            </Badge>
            {action?.(d, waited)}
          </li>
        )
      })}
    </ul>
  )
}

export default function WarehouseIssuePanel({ receiver, userRole, onChanged }: { receiver: 'PRODUCTION' | 'KITCHEN'; userRole?: string; onChanged?: () => void }) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const role = String(userRole || '').toUpperCase()
  const isStore = role === 'WAREHOUSE'
  const isBoss = role === 'DIRECTOR' || role === 'ADMIN'
  const load = useCallback(async () => {
    const meta = await api<ChainMeta>('/api/chain/people')
    const [today, claims, cases] = await Promise.all([
      api<ChainDoc[]>(`/api/transfers?date=${meta.today}`),
      api<ChainDoc[]>('/api/transfers?status=CLAIMED'),
      api<{ cases: ChainCase[] }>('/api/chain/cases?status=OPEN'),
    ])
    return { meta, today, claims, cases: cases.cases.filter((c) => c.can.explain) }
  }, [])
  const { data, error, reload } = usePolled(load)
  const [field, setField] = useState('')
  const [qty, setQty] = useState('')
  const [to, setTo] = useState(receiver)
  const [note, setNote] = useState('')
  const [group, setGroup] = useState('')
  const [past, setPast] = useState({ date: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [key, setKey] = useState(newKey)
  const [ask, setAsk] = useState<Ask | null>(null)
  const close = useCallback(() => setAsk(null), [])
  useEffect(() => setTo(receiver), [receiver])

  if (!data) return error ? <div className={NOTE_RED}>{error}</div> : null
  const { meta, today, claims, cases } = data
  if (!meta.active && !today.length && !claims.length && !cases.length) return null
  const nameOf = (d: ChainDoc) => materialName(d.expenseField, d.product.name, lang === 'ru')
  const changed = () => {
    close()
    void reload()
    onChanged?.()
  }
  const groups = field && to === 'PRODUCTION' ? groupsForField(field) : []
  const ready = Boolean(field) && parseQty(qty) != null && (!isBoss || (past.date !== '' && past.date < meta.today && validReason(past.reason)))

  const issue = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    try {
      const d = await api<ChainDoc>('/api/transfers', { expenseField: field, qty, receiverRole: to, note: note || null, planGroupId: to === 'PRODUCTION' ? group || null : null, ...(isBoss ? { workDate: past.date, backdateReason: past.reason } : {}) }, { key })
      toast.success(`${d.transferNumber}: ${nameOf(d)} ${fmtQty(d.issuedQuantity)} ${formatUnit('kg')} → ${sideName(to, formatDual)}`)
      setField('')
      setQty('')
      setNote('')
      setGroup('')
      setKey(newKey())
      changed()
    } catch (err: any) {
      toast.error(err.message)
      // a refused request was not saved: the corrected one is a new request
      if (err.status) setKey(newKey())
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {cases.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-200 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/20">
          <div className="text-sm text-slate-700 dark:text-slate-200">
            <b className="text-red-700 dark:text-red-300">{c.number}</b> · {materialName(c.expenseField, c.materialName, lang === 'ru')}: {formatDual('siz', 'вы')} {fmtQty(c.issuedQty)}, {formatDual('qabul qiluvchi', 'получатель')} {fmtQty(c.receivedQty)}{' '}
            {formatUnit(c.unit)} — {c.receiverReason}
          </div>
          <button type="button" onClick={() => setAsk({ kind: 'explain', case: c })} className={`${BTN} bg-red-600 text-white hover:bg-red-500`}>
            <MessageSquare size={15} /> {formatDual('Izoh yozish', 'Объяснить')}
          </button>
        </div>
      ))}

      {claims.length > 0 && (
        <SectionCard title={formatDual('Hujjatsiz oldik deyishdi — tasdiqlang', 'Заявлено взятое без документа — подтвердите')} icon={AlertTriangle} tone="indigo">
          <div className="grid gap-3 sm:grid-cols-2">
            {claims.map((d) => (
              <div key={d.id} className="rounded-2xl border border-indigo-200 p-4 dark:border-indigo-900/50">
                <div className="font-extrabold text-slate-900 dark:text-white">{nameOf(d)}</div>
                <div className="text-xs text-slate-500">
                  {d.transferNumber} · {sideName(d.receiverRole, formatDual)}: {d.receivedByName} · {hhmm(d.createdAt)}
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{d.discrepancyReason}</p>
                {isStore && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setAsk({ kind: 'confirm', doc: d })} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
                      {formatDual('Ha, berganman', 'Да, выдал(а)')}
                    </button>
                    <button type="button" onClick={() => setAsk({ kind: 'dispute', doc: d })} className={`${BTN} border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60`}>
                      {formatDual('Men bermaganman', 'Я не выдавал(а)')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {meta.active && (isStore || isBoss) && (
        <SectionCard title={formatDual('Sexga / oshxonaga berish', 'Выдача в цех / на кухню')} icon={ArrowUpRight} tone="emerald">
          <form onSubmit={issue} className="space-y-4">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {meta.chainFields.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setField(f)
                    setGroup('')
                  }}
                  className={`rounded-xl border px-2 py-3 text-sm font-bold ${field === f ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 text-slate-700 hover:border-emerald-400 dark:border-dark-700 dark:text-slate-200'}`}
                >
                  {materialName(f, f, lang === 'ru')}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-stretch gap-2">
              <div className="relative w-40">
                <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" aria-label={formatDual('Miqdor', 'Количество')} className={`${INPUT} pr-10 !text-2xl font-extrabold`} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">{formatUnit('kg')}</span>
              </div>
              <div className="flex overflow-hidden rounded-xl border border-slate-200 dark:border-dark-700">
                {(['PRODUCTION', 'KITCHEN'] as const).map((r) => (
                  <button key={r} type="button" onClick={() => setTo(r)} className={`px-5 py-2.5 text-sm font-bold ${to === r ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'}`}>
                    {sideName(r, formatDual)}
                  </button>
                ))}
              </div>
              {groups.length > 1 && (
                <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label={formatDual('Qaysi mahsulot uchun', 'Для какого продукта')} className={`${INPUT} !w-auto`}>
                  <option value="">{formatDual('Qaysi mahsulot uchun (ixtiyoriy)', 'Для какого продукта (необязательно)')}</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {deskProductName(g, lang === 'ru' ? 'ru' : 'uz')}
                    </option>
                  ))}
                </select>
              )}
              <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={formatDual('Izoh (ixtiyoriy)', 'Примечание (необязательно)')} className={`${INPUT} !w-auto min-w-[160px] flex-1`} />
              <button type="submit" disabled={busy || !ready} className={`${BTN} bg-emerald-600 px-6 text-white hover:bg-emerald-500`}>
                {busy ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />} {formatDual('Berdim', 'Выдал(а)')}
              </button>
            </div>
            {isBoss && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-dark-850">
                <span className="text-slate-500">{formatDual("Siz faqat o'tgan kunda yozilmay qolgan hujjatni kiritasiz:", 'Вы вносите только документ, забытый в прошлый день:')}</span>
                <input type="date" value={past.date} min={meta.chainStartDate || undefined} max={meta.today} onChange={(e) => setPast({ ...past, date: e.target.value })} className={`${INPUT} !w-auto`} />
                <input value={past.reason} maxLength={500} onChange={(e) => setPast({ ...past, reason: e.target.value })} placeholder={formatDual('Sababi (kamida 10 ta harf)', 'Причина (не меньше 10 букв)')} className={`${INPUT} !w-auto min-w-[200px] flex-1`} />
              </div>
            )}
          </form>
        </SectionCard>
      )}

      {today.length > 0 && (
        <SectionCard title={formatDual('Bugungi hujjatlar', 'Документы за сегодня')} icon={FileText} flush>
          <DocumentList
            docs={today}
            action={(d, waited) =>
              d.status === 'IN_TRANSIT' && (isBoss || (isStore && waited < meta.cancelWindowMinutes)) ? (
                <button type="button" onClick={() => setAsk({ kind: 'cancel', doc: d })} className="rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-dark-800">
                  {formatDual('Bekor qilish', 'Отменить')}
                </button>
              ) : null
            }
          />
        </SectionCard>
      )}
      {ask && <AskWindow ask={ask} nameOf={nameOf} onClose={close} onDone={changed} />}
    </div>
  )
}

export function AskWindow({ ask, nameOf, onClose, onDone }: { ask: Ask; nameOf: (d: ChainDoc) => string; onClose: () => void; onDone: () => void }) {
  const { formatDual, formatUnit } = useLanguage()
  const [text, setText] = useState('')
  const [qty, setQty] = useState('')
  const [returned, setReturned] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const titles = {
    cancel: formatDual('Hujjatni bekor qilish', 'Отмена документа'),
    dispute: formatDual('Men bermaganman', 'Я не выдавал(а)'),
    confirm: formatDual('Qancha bergansiz?', 'Сколько вы выдали?'),
    explain: formatDual('Farq sababi', 'Причина расхождения'),
  }
  const ready = ask.kind === 'confirm' ? parseQty(qty) != null : validReason(text)
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    try {
      if (ask.kind === 'explain') await api(`/api/chain/cases/${ask.case.id}/explain`, { text, returned })
      else if (ask.kind === 'confirm') {
        const d = await api<ChainDoc>(`/api/transfers/${ask.doc.id}/confirm-issue`, { issuedQty: qty, version: ask.doc.version })
        const [gave, took] = [fmtQty(d.issuedQuantity), fmtQty(d.receivedQuantity)]
        if (d.status === 'DISCREPANCY') toast.warning(formatDual(`Farq bor: siz ${gave}, ular ${took}. Direktor hal qiladi.`, `Расхождение: вы ${gave}, они ${took}. Решит директор.`), { duration: 9000 })
      } else await api(`/api/transfers/${ask.doc.id}/${ask.kind}`, { reason: text, version: ask.doc.version })
      toast.success(formatDual('Saqlandi', 'Сохранено'))
      onDone()
    } catch (err: any) {
      setMessage(err.message)
      setBusy(false)
    }
  }
  return (
    <ChainModal title={titles[ask.kind]} onClose={onClose}>
      <form onSubmit={send} className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {ask.kind === 'explain' ? (
            <>
              {ask.case.number}: {fmtQty(ask.case.issuedQty)} → {fmtQty(ask.case.receivedQty)} {formatUnit(ask.case.unit)}. {ask.case.receiverName}: «{ask.case.receiverReason}»
            </>
          ) : (
            `${ask.doc.transferNumber} · ${nameOf(ask.doc)}`
          )}
        </p>
        {ask.kind === 'confirm' ? (
          <div className="relative">
            <input autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" aria-label={titles.confirm} className={`${INPUT} py-3 pr-14 !text-3xl font-extrabold`} />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-slate-400">{formatUnit('kg')}</span>
          </div>
        ) : (
          <textarea autoFocus rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={formatDual('Sababini yozing (kamida 10 ta harf)', 'Напишите причину (не меньше 10 букв)')} className={INPUT} />
        )}
        {ask.kind === 'explain' && ask.case.kind === 'TRANSFER_REJECTED' && (
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={returned} onChange={(e) => setReturned(e.target.checked)} className="h-5 w-5 accent-emerald-600" />
            {formatDual('Mahsulot skladga qaytib keldi, qabul qildim', 'Товар вернулся на склад, я его принял(а)')}
          </label>
        )}
        {message && <div className={NOTE_RED}>{message}</div>}
        <button type="submit" disabled={!ready || busy} className={`${BTN} w-full bg-emerald-600 py-3 text-white hover:bg-emerald-500`}>
          {busy && <Loader2 size={16} className="animate-spin" />} {formatDual('Saqlash', 'Сохранить')}
        </button>
      </form>
    </ChainModal>
  )
}
