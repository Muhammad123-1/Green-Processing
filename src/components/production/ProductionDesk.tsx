'use client'

/**
 * Ishlab chiqarish ish stoli (kun davomida):
 *   - har bir mahsulot: rejada qancha, qancha chiqdi, yana qancha chiqarish kerak (qoldi)
 *   - skladdan olingan xomashyo va ombordagi qoldiq
 *   - bir bosishda yozuv: «+ Chiqdi» (tayyor mahsulot kg) yoki «+ Xomashyo» (olingan kg)
 * Kun yopilganda (Kunlik reja) shu yozuvlar yig'indisi taklif qilinadi.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowRight, CalendarDays, CheckCircle2, Clock, Loader2, Package, Plus, Target, Trash2, Truck } from 'lucide-react'
import { Badge, EmptyState, SectionCard, StatCard, TD, TH, THEAD, TR } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import IncomingTransfersPanel from '@/components/chain/IncomingTransfersPanel'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { DESK_PRODUCTS, deskProductName, parseDeleteReason, type DeskEntry, type DeskKind, type DeskProduct, type DeskRow } from '@/lib/productionDesk'

interface DeskData {
  date: string
  today: string
  plan: { status: string; shipDate: string | null; customer: string } | null
  rows: DeskRow[]
  totals: { plannedQty: number; producedQty: number; leftQty: number; rawTakenQty: number }
  entries: DeskEntry[]
  products: DeskProduct[]
  /** products whose raw material comes from warehouse documents */
  autoRawGroups?: string[]
  can: { write: boolean }
  me: number | null
}

/** Adds a just-saved entry to the figures on screen without waiting for the reload. */
function withEntry(d: DeskData, e: DeskEntry): DeskData {
  const r1 = (n: number) => Math.round(n * 10) / 10
  let rows = d.rows
  if (rows.some((r) => r.groupId === e.groupId)) {
    rows = rows.map((r) => {
      if (r.groupId !== e.groupId) return r
      const producedQty = e.kind === 'OUTPUT' ? r1(r.producedQty + e.qty) : r.producedQty
      const rawTakenQty = e.kind === 'RAW' ? r1(r.rawTakenQty + e.qty) : r.rawTakenQty
      const planned = r.plannedQty
      return {
        ...r,
        producedQty,
        rawTakenQty,
        leftQty: planned == null ? null : r1(Math.max(0, planned - producedQty)),
        overQty: planned == null ? 0 : r1(Math.max(0, producedQty - planned)),
        progress: planned ? Math.min(1, producedQty / planned) : r.progress,
        lastAt: new Date(e.createdAt).toISOString(),
      }
    })
  }
  const totals = {
    plannedQty: d.totals.plannedQty,
    producedQty: r1(rows.reduce((n, r) => n + r.producedQty, 0)),
    leftQty: r1(rows.reduce((n, r) => n + (r.leftQty ?? 0), 0)),
    rawTakenQty: r1(rows.reduce((n, r) => n + r.rawTakenQty, 0)),
  }
  return { ...d, rows, totals, entries: [e, ...d.entries] }
}

const fmtKg = (n: number | null | undefined) => (n == null ? '—' : (Math.round(n * 10) / 10).toLocaleString('ru-RU'))
const hhmm = (v: string | Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(v))
const dmy = (v: string) => v.split('-').reverse().join('.')

const TXT = {
  uz: {
    plan: 'Reja', made: 'Chiqdi', left: 'Qoldi', raw: 'Xomashyo olindi', need: 'kerak', stock: 'Omborda',
    planTotal: 'Reja jami', madeTotal: 'Chiqarildi', leftTotal: 'Chiqarish kerak', rawTotal: 'Xomashyo olindi',
    addOut: 'Chiqdi', addRaw: 'Xomashyo', other: 'Boshqa mahsulot', save: 'Yozish', cancel: 'Bekor',
    kgOut: 'Chiqqan tayyor mahsulot, kg', kgRaw: 'Skladdan olingan xomashyo, kg', note: 'Izoh (ixtiyoriy)',
    done: 'Bajarildi', over: 'ortiq', noPlanLine: 'rejada yo\'q', last: 'oxirgi',
    noPlan: "Bu kunga reja yuklanmagan — chiqqan mahsulotni baribir yozib borish mumkin",
    closed: 'Kun yopilgan', open: 'Reja ochiq', toPlan: 'Kunni yopish — Kunlik reja',
    log: 'Kun yozuvlari', noEntries: "Hali yozuv yo'q", colTime: 'Vaqt', colProduct: 'Mahsulot', colKind: 'Turi', colQty: 'Miqdor', colWho: 'Kim',
    kOut: 'Tayyor mahsulot', kRaw: 'Xomashyo', saved: 'Yozildi', deleted: "O'chirildi", confirmDel: "Yozuv o'chirilsinmi?",
    pickProduct: 'Mahsulotni tanlang', empty: "Rejada mahsulot yo'q",
    newProduct: 'Yangi mahsulot nomi', add: "Qo'shish", addedStays: "Qo'shilgan mahsulot ish stolida doim turadi, uni olib tashlab bo'lmaydi.",
    reason: "O'chirish sababi (majburiy)", doDelete: "O'chirish", needReason: "O'chirish sababini yozing", deletedBy: "O'chirdi:",
    autoRaw: 'Skladdan qabul qilganda avtomatik yoziladi', fromStore: 'Skladdan',
    delStays: "Yozuv bazada sababi bilan saqlanib qoladi va hisobga kirmaydi; uni hech kim butunlay o'chira olmaydi.",
  },
  ru: {
    plan: 'План', made: 'Выпущено', left: 'Осталось', raw: 'Сырьё взято', need: 'нужно', stock: 'На складе',
    planTotal: 'План всего', madeTotal: 'Выпущено', leftTotal: 'Осталось выпустить', rawTotal: 'Сырьё взято',
    addOut: 'Выпуск', addRaw: 'Сырьё', other: 'Другой продукт', save: 'Записать', cancel: 'Отмена',
    kgOut: 'Выпущено готовой продукции, кг', kgRaw: 'Взято сырья со склада, кг', note: 'Комментарий (необязательно)',
    done: 'Выполнено', over: 'сверх плана', noPlanLine: 'нет в плане', last: 'последняя',
    noPlan: 'План на этот день не загружен — выпуск всё равно можно записывать',
    closed: 'День закрыт', open: 'План открыт', toPlan: 'Закрыть день — Дневной план',
    log: 'Записи дня', noEntries: 'Записей пока нет', colTime: 'Время', colProduct: 'Продукт', colKind: 'Тип', colQty: 'Кол-во', colWho: 'Кто',
    kOut: 'Готовая продукция', kRaw: 'Сырьё', saved: 'Записано', deleted: 'Удалено', confirmDel: 'Удалить запись?',
    pickProduct: 'Выберите продукт', empty: 'В плане нет продуктов',
    newProduct: 'Название нового продукта', add: 'Добавить', addedStays: 'Добавленный продукт всегда остаётся на столе, убрать его нельзя.',
    reason: 'Причина удаления (обязательно)', doDelete: 'Удалить', needReason: 'Укажите причину удаления', deletedBy: 'Удалил:',
    autoRaw: 'Записывается автоматически при приёмке со склада', fromStore: 'Со склада',
    delStays: 'Запись остаётся в базе с причиной и не учитывается; полностью её не может удалить никто.',
  },
}

const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-dark-700 dark:bg-dark-800 dark:text-white'

function EntryForm({ kind, t, onSave, onCancel }: { kind: DeskKind; t: (typeof TXT)['uz']; onSave: (qty: string, note: string) => Promise<boolean>; onCancel: () => void }) {
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const ok = await onSave(qty, note)
    setBusy(false)
    if (ok) onCancel()
  }
  return (
    <form onSubmit={submit} className={`mt-3 space-y-2 rounded-2xl border p-3 ${kind === 'OUTPUT' ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20' : 'border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20'}`}>
      <label className="block text-[11px] font-semibold text-slate-500">{kind === 'OUTPUT' ? t.kgOut : t.kgRaw}</label>
      <div className="flex gap-2">
        <input ref={ref} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" className={`${input} text-lg font-bold`} />
        <button type="submit" disabled={busy || !qty.trim()} className={`shrink-0 rounded-xl px-4 text-sm font-bold text-white disabled:opacity-50 ${kind === 'OUTPUT' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-amber-600 hover:bg-amber-500'}`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : t.save}
        </button>
      </div>
      <div className="flex gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.note} className={`${input} text-xs`} />
        <button type="button" onClick={onCancel} className="shrink-0 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-white/70 dark:hover:bg-dark-800">
          {t.cancel}
        </button>
      </div>
    </form>
  )
}

function ProductCard({ row, name, t, L, canWrite, autoRaw, open, setOpen, onSave }: {
  /** raw material is written by the warehouse document, not by hand */
  autoRaw: boolean
  row: DeskRow
  L: 'uz' | 'ru'
  name: string
  t: (typeof TXT)['uz']
  canWrite: boolean
  open: DeskKind | null
  setOpen: (k: DeskKind | null) => void
  onSave: (kind: DeskKind, qty: string, note: string) => Promise<boolean>
}) {
  const planned = row.plannedQty != null
  const done = planned && row.leftQty === 0
  const pct = row.progress != null ? Math.round(row.progress * 100) : null
  return (
    <div className={`flex flex-col rounded-3xl border bg-white p-4 shadow-sm dark:bg-dark-900 sm:p-5 ${done ? 'border-emerald-300 dark:border-emerald-800' : 'border-slate-200 dark:border-dark-750'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-base font-bold text-slate-900 dark:text-white">{name}</div>
          <div className="text-xs text-slate-500">
            {planned ? `${t.plan} ${fmtKg(row.plannedQty)} ${row.unit}` : t.noPlanLine}
            {row.lastAt && (
              <span className="ml-2 inline-flex items-center gap-0.5 text-slate-400">
                <Clock size={11} /> {hhmm(row.lastAt)}
              </span>
            )}
          </div>
        </div>
        {done ? (
          <Badge tone="emerald" icon={CheckCircle2}>{t.done}</Badge>
        ) : pct != null ? (
          <span className="text-sm font-bold text-slate-400">{pct}%</span>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-400">{t.made}</div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {fmtKg(row.producedQty)} <span className="text-sm font-semibold text-slate-400">{row.unit}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-400">{t.left}</div>
          <div className={`text-2xl font-extrabold ${!planned ? 'text-slate-300 dark:text-slate-600' : done ? 'text-slate-300 dark:text-slate-600' : 'text-slate-900 dark:text-white'}`}>
            {planned ? fmtKg(row.leftQty) : '—'} {planned && <span className="text-sm font-semibold text-slate-400">{row.unit}</span>}
          </div>
          {row.overQty > 0 && <div className="text-xs font-semibold text-amber-600">+{fmtKg(row.overQty)} {t.over}</div>}
        </div>
      </div>

      {pct != null && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-dark-800">
          <div className={`h-full rounded-full transition-all ${done ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} />
        </div>
      )}

      <div className="mt-3 space-y-1 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <Truck size={12} className="shrink-0 text-amber-500" />
          {t.raw}: <b className="text-slate-700 dark:text-slate-200">{fmtKg(row.rawTakenQty)} kg</b>
        </div>
      </div>

      {canWrite &&
        (open ? (
          <EntryForm kind={open} t={t} onSave={(q, n) => onSave(open, q, n)} onCancel={() => setOpen(null)} />
        ) : (
          <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
            <button type="button" onClick={() => setOpen('OUTPUT')} className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500">
              <Plus size={16} /> {t.addOut}
            </button>
            {autoRaw ? (
              <span className="flex items-center justify-center rounded-xl bg-slate-50 px-2 py-1.5 text-center text-[11px] font-semibold leading-tight text-slate-500 dark:bg-dark-850">{t.autoRaw}</span>
            ) : (
            <button type="button" onClick={() => setOpen('RAW')} className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 py-2.5 text-sm font-bold text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/30">
              <Plus size={16} /> {t.addRaw}
            </button>
            )}
          </div>
        ))}
    </div>
  )
}

export default function ProductionDesk() {
  const { lang } = useLanguage()
  const L: 'uz' | 'ru' = String(lang).startsWith('ru') ? 'ru' : 'uz'
  const t = TXT[L]
  const [date, setDate] = useState('')
  const [data, setData] = useState<DeskData | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState<{ groupId: string; kind: DeskKind } | null>(null)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [delId, setDelId] = useState<number | null>(null)
  const [delReason, setDelReason] = useState('')
  const [delBusy, setDelBusy] = useState(false)
  const reqNo = useRef(0)

  const load = useCallback(async (d: string, quiet = false) => {
    const my = ++reqNo.current
    if (!quiet) setLoading(true)
    try {
      const res = await fetch(`/api/production/desk${d ? `?date=${d}` : ''}`, { cache: 'no-store' })
      const json = await res.json()
      if (my !== reqNo.current) return
      if (!res.ok) throw new Error(json.error || 'Xatolik')
      setData(json)
      if (!d) setDate(json.date)
    } catch (e: any) {
      if (!quiet && my === reqNo.current) toast.error(e?.message || 'Yuklashda xatolik')
    } finally {
      if (my === reqNo.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(date)
    setOpen(null)
    setDelId(null)
  }, [date, load])

  // others write on the same desk: refresh quietly every minute
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden && !open) load(date, true)
    }, 60_000)
    return () => clearInterval(id)
  }, [date, open, load])

  const save = async (groupId: string, kind: DeskKind, qty: string, note: string) => {
    const res = await fetch('/api/production/desk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date, groupId, kind, qty, note }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || 'Xatolik')
      return false
    }
    toast.success(`${t.saved}: ${deskProductName(groupId, L, data?.products)} ${qty} kg`)
    // the entry counts at once; the full refresh (plan, stock) follows in the background
    setData((d) => (d ? withEntry(d, json) : d))
    load(date, true)
    return true
  }

  /** strikes an entry out with a reason (it stays in the database and stops counting) */
  const remove = async () => {
    if (delId == null || delBusy) return
    if (!parseDeleteReason(delReason)) return toast.error(t.needReason)
    setDelBusy(true)
    try {
      const res = await fetch(`/api/production/desk?id=${delId}&reason=${encodeURIComponent(delReason.trim())}`, { method: 'DELETE' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) return toast.error(json.error || 'Xatolik')
      toast.success(t.deleted)
      // the struck-out entry stops counting at once; the full refresh follows
      setData((d) => {
        if (!d) return d
        const gone = d.entries.find((e) => e.id === delId)
        if (!gone) return d
        const back = withEntry({ ...d, entries: d.entries.filter((e) => e.id !== delId) }, { ...gone, qty: -gone.qty })
        return { ...back, entries: d.entries.map((e) => (e.id === delId ? { ...e, ...json } : e)) }
      })
      setDelId(null)
      setDelReason('')
      load(date, true)
    } finally {
      setDelBusy(false)
    }
  }

  /** adds a product to the desk for good (kept in Settings; it cannot be removed) */
  const addProduct = async (name: string) => {
    if (adding || !name.trim()) return
    setAdding(true)
    try {
      const res = await fetch('/api/production/desk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'addProduct', name }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) return toast.error(json.error || 'Xatolik')
      setNewName('')
      await load(date, true)
      setOpen({ groupId: json.groupId, kind: 'OUTPUT' })
    } finally {
      setAdding(false)
    }
  }

  const nameOf = (groupId: string, product: string) =>
    DESK_PRODUCTS.some((p) => p.groupId === groupId) || data?.products?.some((p) => p.groupId === groupId) ? deskProductName(groupId, L, data?.products) : getLocalizedName(product, L)

  const rows: DeskRow[] = data?.rows || []
  const notShown = DESK_PRODUCTS.filter((p) => !rows.some((r) => r.groupId === p.groupId))
  const totals = data?.totals
  const canWrite = !!data?.can.write
  const pct = totals && totals.plannedQty > 0 ? Math.round((Math.min(totals.producedQty, totals.plannedQty) / totals.plannedQty) * 100) : null

  return (
    <div className="space-y-4">
      <IncomingTransfersPanel receiver="PRODUCTION" onChanged={() => load(date, true)} />

      {/* Day bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:p-4">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 dark:border-dark-700">
          <CalendarDays size={16} className="text-slate-400" />
          <input type="date" value={date} max={data?.today} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white" />
        </label>
        {data?.date === data?.today && date && <Badge tone="blue">{L === 'ru' ? 'Сегодня' : 'Bugun'}</Badge>}
        {data?.plan ? <Badge tone={data.plan.status === 'CLOSED' ? 'slate' : 'emerald'}>{data.plan.status === 'CLOSED' ? t.closed : t.open}</Badge> : null}
        {loading && <Loader2 size={16} className="animate-spin text-slate-400" />}
        <Link href="/daily-plan" className="ml-auto flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400">
          {t.toPlan} <ArrowRight size={13} />
        </Link>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t.planTotal} value={`${fmtKg(totals?.plannedQty)} kg`} icon={Target} tone="blue" sub={data?.plan ? `${data.rows.filter((r) => r.plannedQty != null).length} ${L === 'ru' ? 'продуктов' : 'mahsulot'}` : '—'} />
        <StatCard label={t.madeTotal} value={`${fmtKg(totals?.producedQty)} kg`} icon={Package} tone="emerald" sub={pct != null ? `${pct}%` : undefined} />
        <StatCard label={t.leftTotal} value={`${fmtKg(totals?.leftQty)} kg`} icon={Clock} tone="amber" valueTone={totals && totals.leftQty > 0 ? 'amber' : undefined} />
        <StatCard label={t.rawTotal} value={`${fmtKg(totals?.rawTakenQty)} kg`} icon={Truck} tone="slate" />
      </div>

      {!loading && !data?.plan && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">{t.noPlan}</div>
      )}

      {/* Products */}
      {rows.length === 0 && !loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white dark:border-dark-750 dark:bg-dark-900">
          <EmptyState icon={Package} title={t.empty} />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <ProductCard
              key={r.groupId}
              row={r}
              name={nameOf(r.groupId, r.product)}
              t={t}
              L={L}
              canWrite={canWrite}
              autoRaw={!!data?.autoRawGroups?.includes(r.groupId)}
              open={open?.groupId === r.groupId ? open.kind : null}
              setOpen={(k) => setOpen(k ? { groupId: r.groupId, kind: k } : null)}
              onSave={(kind, q, n) => save(r.groupId, kind, q, n)}
            />
          ))}
        </div>
      )}

      {canWrite && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-3 dark:border-dark-700 dark:bg-dark-900/60">
          <span className="text-xs font-semibold text-slate-500">
            <Plus size={12} className="inline" /> {t.other}:
          </span>
          {notShown.map((p) => (
            <button
              key={p.groupId}
              type="button"
              disabled={adding}
              onClick={() => addProduct(p.uz)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-50 dark:border-dark-700 dark:bg-dark-900 dark:text-slate-300"
            >
              {p[L]}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              addProduct(newName)
            }}
            className="flex items-center gap-1.5"
          >
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t.newProduct} maxLength={60} className={`${input} w-48 py-1 text-xs`} />
            <button type="submit" disabled={adding || newName.trim().length < 2} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
              {adding ? <Loader2 size={13} className="animate-spin" /> : t.add}
            </button>
          </form>
          <span className="w-full text-[11px] text-slate-400">{t.addedStays}</span>
        </div>
      )}

      {/* Entries of the day */}
      <SectionCard title={`${t.log}${data ? ` · ${dmy(data.date)}` : ''}`} icon={Clock} flush>
        {!data?.entries.length ? (
          <EmptyState icon={Clock} title={t.noEntries} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                <tr className="text-left">
                  <th className={TH}>{t.colTime}</th>
                  <th className={TH}>{t.colProduct}</th>
                  <th className={TH}>{t.colKind}</th>
                  <th className={`${TH} text-right`}>{t.colQty}</th>
                  <th className={TH}>{t.colWho}</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <React.Fragment key={e.id}>
                  <tr className={`${TR} ${e.deletedAt ? 'opacity-60' : ''}`}>
                    <td className={`${TD} font-mono text-xs text-slate-500`}>{hhmm(e.createdAt)}</td>
                    <td className={TD}>
                      <div className={`font-semibold text-slate-900 dark:text-white ${e.deletedAt ? 'line-through' : ''}`}>{nameOf(e.groupId, e.product)}</div>
                      {e.note && <div className="text-xs text-slate-500">{e.note}</div>}
                      {e.deletedAt && (
                        <div className="mt-0.5 text-xs font-semibold text-red-600">
                          {t.deletedBy} {e.deletedBy} · {hhmm(e.deletedAt)}: {e.deleteReason}
                        </div>
                      )}
                    </td>
                    <td className={TD}>{e.kind === 'OUTPUT' ? <Badge tone="emerald">{t.kOut}</Badge> : <Badge tone="amber">{e.source === 'TRANSFER' ? `${t.kRaw} · ${t.fromStore}` : t.kRaw}</Badge>}</td>
                    <td className={`${TD} text-right font-bold ${e.deletedAt ? 'line-through' : ''}`}>
                      {fmtKg(e.qty)} {e.unit}
                    </td>
                    <td className={`${TD} text-xs text-slate-600 dark:text-slate-300`}>{e.createdBy}</td>
                    <td className={`${TD} text-right`}>
                      {canWrite && !e.deletedAt && e.source !== 'TRANSFER' && e.createdById === data.me && delId !== e.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setDelId(e.id)
                            setDelReason('')
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                          title="O'chirish"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                  {delId === e.id && (
                    <tr className="bg-red-50/60 dark:bg-red-950/20">
                      <td colSpan={6} className="px-4 py-3">
                        <form
                          onSubmit={(ev) => {
                            ev.preventDefault()
                            remove()
                          }}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <input autoFocus value={delReason} onChange={(ev) => setDelReason(ev.target.value)} placeholder={t.reason} maxLength={300} className={`${input} min-w-[240px] flex-1 text-xs`} />
                          <button type="submit" disabled={delBusy || !parseDeleteReason(delReason)} className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50">
                            {delBusy ? <Loader2 size={13} className="animate-spin" /> : t.doDelete}
                          </button>
                          <button type="button" onClick={() => setDelId(null)} className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-white dark:hover:bg-dark-800">
                            {t.cancel}
                          </button>
                          <span className="w-full text-[11px] text-slate-500">{t.delStays}</span>
                        </form>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
