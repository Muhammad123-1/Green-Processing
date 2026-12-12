'use client'

/**
 * «Came from the warehouse — accept it»: stands on top of the shop's desk, the daily plan and the kitchen.
 * The receiver weighs and writes their own figure; the issued one is not shown until it is saved (blind
 * weighing), so nobody copies a number instead of weighing. Other roles see the same list without buttons.
 */
import React, { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2, Clock, HandMetal, Loader2, PackageCheck, Scale, Truck, XCircle } from 'lucide-react'
import { Badge, SectionCard } from '@/components/common/PageKit'
import CameraCapture from '@/components/quality-acts/CameraCapture'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { materialName, parseQty, validReason } from '@/lib/chainControl'
import ChainModal from './ChainModal'
import { ApiError, BTN, INPUT, NOTE_RED, REJECT_LABELS, api, fmtQty, hhmm, minutesText, newKey, useNow, usePolled, type ChainDoc, type ChainMeta } from './chainClient'

type Open = { kind: 'accept' | 'reject'; doc: ChainDoc } | { kind: 'claim' }

export default function IncomingTransfersPanel({ receiver, onChanged }: { receiver: 'PRODUCTION' | 'KITCHEN'; onChanged?: () => void }) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const load = useCallback(async () => {
    const [meta, docs] = await Promise.all([
      api<ChainMeta>('/api/chain/people'),
      api<ChainDoc[]>(`/api/transfers?status=IN_TRANSIT,CLAIMED&targetLocation=${receiver === 'KITCHEN' ? 'OSHXONA' : 'SEX'}`),
    ])
    return { meta, docs }
  }, [receiver])
  const { data, error, reload } = usePolled(load)
  const [open, setOpen] = useState<Open | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const now = useNow()

  if (!data) return error ? <div className={NOTE_RED}>{error}</div> : null
  const { meta, docs } = data
  // only the receiving side confirms: nobody does it for them, the director included
  const canConfirm = meta.role === receiver
  const incoming = docs.filter((d) => d.status === 'IN_TRANSIT')
  const claims = docs.filter((d) => d.status === 'CLAIMED')
  // nothing to show until the chain is switched on or a document waits
  if (!meta.active && !docs.length) return null
  const nameOf = (d: ChainDoc) => materialName(d.expenseField, d.product.name, lang === 'ru')

  return (
    <SectionCard
      title={
        <>
          {formatDual('Skladdan keldi — qabul qiling', 'Пришло со склада — примите')}
          {incoming.length > 0 && <Badge tone="amber">{incoming.length}</Badge>}
        </>
      }
      icon={PackageCheck}
      tone={incoming.length ? 'amber' : 'emerald'}
      actions={
        meta.active && canConfirm ? (
          <button type="button" onClick={() => setOpen({ kind: 'claim' })} className={`${BTN} border border-slate-200 py-2 text-slate-600 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-300 dark:hover:bg-dark-800`}>
            <HandMetal size={15} /> {formatDual('Skladdan hujjatsiz oldim', 'Взял со склада без документа')}
          </button>
        ) : undefined
      }
    >
      {docs.length === 0 && <p className="text-sm text-slate-500">{formatDual("Qabul qilinmagan yuk yo'q.", 'Непринятых поставок нет.')}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {incoming.map((d) => {
          const left = d.dueAt ? Math.round((new Date(d.dueAt).getTime() - now) / 60_000) : null
          const late = left != null && left < 0
          return (
            <div key={d.id} className={`flex flex-col rounded-2xl border-2 p-4 ${late ? 'border-red-300 bg-red-50/60 dark:border-red-900/60 dark:bg-red-950/20' : 'border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/10'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xl font-extrabold text-slate-900 dark:text-white">{nameOf(d)}</div>
                  <div className="text-xs text-slate-500">
                    {d.transferNumber} · {d.workDate && d.workDate !== meta.today ? `${d.workDate} · ` : ''}
                    {hhmm(d.createdAt)}
                  </div>
                </div>
                {left != null && (
                  <Badge tone={late ? 'red' : 'amber'} icon={Clock}>
                    {late ? `${minutesText(-left, formatDual)} ${formatDual('kechikdi', 'опоздание')}` : `${minutesText(left, formatDual)} ${formatDual('qoldi', 'осталось')}`}
                  </Badge>
                )}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                <Truck size={14} className="shrink-0 text-amber-500" /> {formatDual('Berdi', 'Выдал(а)')}: <b>{d.issuedByName || '—'}</b>
                {d.issuedQuantity != null && (
                  <span className="ml-auto font-bold">
                    {fmtQty(d.issuedQuantity)} {formatUnit(d.issuedUnit)}
                  </span>
                )}
              </div>
              {d.notes && !d.notes.includes('FIFO_META') && <div className="mt-1 text-xs text-slate-500">{d.notes}</div>}
              {canConfirm && (
                <div className="mt-auto grid grid-cols-[1fr_auto] gap-2 pt-4">
                  <button type="button" onClick={() => setOpen({ kind: 'accept', doc: d })} className={`${BTN} bg-emerald-600 py-3 text-white hover:bg-emerald-500`}>
                    <Scale size={17} className="shrink-0" /> {formatDual('Tortdim — qabul qilish', 'Взвесил — принять')}
                  </button>
                  <button type="button" onClick={() => setOpen({ kind: 'reject', doc: d })} className={`${BTN} border border-red-200 bg-white text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-transparent dark:hover:bg-red-950/30`}>
                    <XCircle size={16} className="shrink-0" /> {formatDual('Rad etish', 'Отказать')}
                  </button>
                </div>
              )}
            </div>
          )
        })}
        {claims.map((d) => (
          <div key={d.id} className="rounded-2xl border border-slate-200 p-4 text-sm dark:border-dark-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-slate-900 dark:text-white">
                {nameOf(d)} · {fmtQty(d.receivedQuantity)} {formatUnit(d.issuedUnit)}
              </b>
              <Badge>{formatDual('Sklad tasdiqlashi kutilmoqda', 'Ждём подтверждения склада')}</Badge>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {d.transferNumber} · {d.receivedByName} · {hhmm(d.createdAt)}
            </div>
            <div className="mt-1 text-xs text-slate-500">{d.discrepancyReason}</div>
          </div>
        ))}
      </div>
      {open && (
        <ReceiveWindow
          open={open}
          meta={meta}
          title={open.kind === 'claim' ? '' : nameOf(open.doc)}
          onClose={close}
          onDone={() => {
            close()
            void reload()
            onChanged?.()
          }}
        />
      )}
    </SectionCard>
  )
}

const pick = (on: boolean, red = false) =>
  `rounded-xl border px-2 py-3 text-sm font-bold ${on ? (red ? 'border-red-600 bg-red-600 text-white' : 'border-emerald-600 bg-emerald-600 text-white') : 'border-slate-200 text-slate-700 dark:border-dark-700 dark:text-slate-200'}`

function ReceiveWindow({ open, meta, title, onClose, onDone }: { open: Open; meta: ChainMeta; title: string; onClose: () => void; onDone: () => void }) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const [field, setField] = useState('')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [category, setCategory] = useState('')
  const [needReason, setNeedReason] = useState(open.kind !== 'accept')
  const [message, setMessage] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [person, setPerson] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [key] = useState(newKey)
  const doc = open.kind === 'claim' ? null : open.doc

  const addPhoto = async (file: File) => {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.url) throw new Error(j.error || 'Surat yuklanmadi')
      setPhoto(j.url)
    } catch (e: any) {
      toast.error(e?.message || 'Surat yuklanmadi')
    } finally {
      setUploading(false)
    }
  }

  const ready =
    (open.kind === 'reject' ? Boolean(category) : parseQty(qty) != null) &&
    (open.kind !== 'claim' || Boolean(field)) &&
    (!needReason || validReason(reason)) &&
    (!meta.requirePin || (Boolean(person) && /^\d{4,6}$/.test(pin)))

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setMessage('')
    const common = { reason: reason || null, photoUrl: photo, ...(meta.requirePin ? { actorUserId: Number(person), pin } : {}) }
    try {
      if (open.kind === 'claim') {
        const r = await api<ChainDoc>('/api/transfers/claim', { ...common, expenseField: field, receivedQty: qty }, { key })
        toast.success(formatDual(`${r.transferNumber}: skladga tasdiqlash uchun yuborildi`, `${r.transferNumber}: отправлено складу на подтверждение`))
      } else if (open.kind === 'reject') {
        await api(`/api/transfers/${open.doc.id}/reject`, { ...common, category, version: open.doc.version })
        toast.success(formatDual('Rad etildi: farq ishi ochildi', 'Отказ записан: открыто дело о расхождении'))
      } else {
        const r = await api<ChainDoc>(`/api/transfers/${open.doc.id}/accept`, { ...common, receivedQty: qty, version: open.doc.version })
        const u = formatUnit(r.issuedUnit)
        const [gave, took] = [fmtQty(r.issuedQuantity), fmtQty(r.receivedQuantity)]
        if (r.status === 'ACCEPTED') toast.success(formatDual(`Qabul qilindi: ${took} ${u}. Sklad bilan mos.`, `Принято: ${took} ${u}. Совпадает со складом.`))
        else toast.warning(formatDual(`Farq bilan qabul qilindi: sklad ${gave}, siz ${took} ${u}. Direktor hal qiladi.`, `Принято с расхождением: склад ${gave}, вы ${took} ${u}. Решит директор.`), { duration: 9000 })
      }
      onDone()
    } catch (err) {
      const er = err as ApiError
      if (er.code === 'REASON_REQUIRED') setNeedReason(true)
      if (er.code?.startsWith('PIN')) setPin('')
      setMessage(er.message)
      setBusy(false)
    }
  }

  const heading =
    open.kind === 'claim'
      ? formatDual('Skladdan hujjatsiz oldim', 'Взял со склада без документа')
      : open.kind === 'reject'
        ? `${title}: ${formatDual('rad etish', 'отказ')}`
        : `${title}: ${formatDual('qancha keldi?', 'сколько пришло?')}`

  return (
    <ChainModal title={heading} onClose={onClose}>
      <form onSubmit={send} className="space-y-4">
        {open.kind === 'claim' && (
          <div className="grid grid-cols-3 gap-2">
            {meta.chainFields.map((f) => (
              <button key={f} type="button" onClick={() => setField(f)} className={pick(field === f)}>
                {materialName(f, f, lang === 'ru')}
              </button>
            ))}
          </div>
        )}
        {open.kind === 'reject' ? (
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(REJECT_LABELS).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setCategory(k)} className={pick(category === k, true)}>
                {formatDual(l[0], l[1])}
              </button>
            ))}
          </div>
        ) : (
          <label className="block text-sm font-semibold text-slate-600 dark:text-slate-300">
            {formatDual("O'zingiz tortgan miqdor", 'Вес, который вы взвесили сами')}
            <span className="relative mt-1 block">
              <input autoFocus={open.kind === 'accept'} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" className={`${INPUT} py-3 pr-14 !text-3xl font-extrabold`} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-slate-400">{formatUnit(doc?.issuedUnit || 'kg')}</span>
            </span>
          </label>
        )}
        {message && (
          <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {message}
          </div>
        )}
        {needReason && (
          <label className="block text-sm font-semibold text-slate-600 dark:text-slate-300">
            {open.kind === 'claim' ? formatDual('Nega hujjatsiz olindi?', 'Почему без документа?') : formatDual('Sababi', 'Причина')} *
            <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={`${INPUT} mt-1`} placeholder={formatDual('Kamida 10 ta harf', 'Не меньше 10 букв')} />
          </label>
        )}
        {meta.requirePin && (
          <div className="grid grid-cols-[1fr_120px] gap-2">
            <select value={person} onChange={(e) => setPerson(e.target.value)} className={INPUT} aria-label={formatDual('Ismingiz', 'Ваше имя')}>
              <option value="">{formatDual('Ismingizni tanlang', 'Выберите своё имя')}</option>
              {meta.people.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.hasPin}>
                  {p.name}
                  {p.hasPin ? '' : ` (${formatDual("PIN yo'q", 'нет PIN')})`}
                </option>
              ))}
            </select>
            <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN" aria-label="PIN" className={`${INPUT} text-center tracking-widest`} />
          </div>
        )}
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <CameraCapture busy={uploading} onCapture={addPhoto} />
          {photo ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
              <CheckCircle2 size={15} /> {formatDual('Surat biriktirildi', 'Фото добавлено')}
            </span>
          ) : (
            formatDual('Tarozi surati (ixtiyoriy)', 'Фото весов (необязательно)')
          )}
        </div>
        <button type="submit" disabled={!ready || busy || uploading} className={`${BTN} w-full py-3.5 !text-base text-white ${open.kind === 'reject' ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'}`}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
          {open.kind === 'claim' ? formatDual('Skladga yuborish', 'Отправить складу') : open.kind === 'reject' ? formatDual('Rad etish', 'Отказать') : formatDual('Qabul qilish', 'Принять')}
        </button>
      </form>
    </ChainModal>
  )
}
