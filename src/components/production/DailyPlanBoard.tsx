'use client'

/**
 * Kunlik reja (KFC zayavkasi):
 *   1. Ishlab chiqarish zayavka faylini yuklaydi -> «Bugungi reja» oynasi ochiladi
 *   2. Har bir mahsulot: bugun qancha chiqarish kerak, qancha xomashyo kerak, omborda qancha bor
 *   3. Yetmasa — bitta tugma bilan Ta'minotga xabar
 *   4. Kun oxirida: haqiqiy chiqqan mahsulot, sarflangan xomashyo, farq sababi -> reja yopiladi, brak hisoblanadi
 *   5. Reja / haqiqiy tarixi (analitika)
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CalendarDays, CheckCircle2, FileUp, Loader2, Lock, Send, Unlock, X } from 'lucide-react'
import { toast } from 'sonner'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { needsReason } from '@/lib/dailyPlan'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { localizeUnit } from '@/lib/units'

const dmy = (v: unknown) => String(v || '').slice(0, 10).split('-').reverse().join('.')
const name = (n: string) => getLocalizedName(n, 'uz')
const input =
  'w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500'
const card = 'rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:p-5'

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <div onClick={onClose} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div onClick={(e) => e.stopPropagation()} className={`max-h-[90vh] w-full overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-dark-750 dark:bg-dark-900 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-800 dark:bg-dark-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
      </div>
    </div>,
    document.body
  )
}

const ddmm = (v: string | null | undefined) => (v ? `${v.slice(8, 10)}.${v.slice(5, 7)}` : '')
const pct = (n: number | null | undefined) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n}%`)

/** Where the % came from: the last day the product was made, or greens (no %). */
function YieldNote({ l }: { l: any }) {
  if (l.yieldSource === 'NO_LOSS') return <div className="text-[11px] text-slate-400">ko'kat: foizsiz</div>
  if (!l.yieldDate) return null
  return <div className="text-[11px] text-slate-400">{ddmm(l.yieldDate)} dagi chiqish{l.yieldSource === 'PLAN_CLOSE' ? ' (yopilgan reja)' : ''}</div>
}

function PlanTable({ lines }: { lines: any[] }) {
  const { lang } = useLanguage()
  const q = (n: number | null | undefined, unit = 'kg') => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
  const totalPlan = lines.reduce((n, l) => n + l.plannedQty, 0)
  const known = lines.filter((l) => l.plannedRawQty != null)
  const totalRaw = known.reduce((n, l) => n + l.plannedRawQty, 0)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase text-slate-500">
            <th className="py-2 pr-3">Mahsulot</th>
            <th className="py-2 pr-3 text-right">Reja</th>
            <th className="py-2 pr-3 text-right">%</th>
            <th className="py-2 pr-3 text-right">Skladdan olish</th>
            <th className="py-2 pr-3 text-right">Otxod</th>
            <th className="py-2 pr-3 text-right">Restoranlar</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <React.Fragment key={l.id}>
              <tr className="border-t border-slate-100 dark:border-dark-800">
                <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{name(l.product)}</td>
                <td className="py-2 pr-3 text-right font-bold text-blue-600">{q(l.plannedQty, l.unit)}</td>
                <td className="py-2 pr-3 text-right">
                  {l.yieldPercent == null ? <span className="text-xs text-slate-400">foiz yo'q</span> : <span className="font-semibold">{l.yieldPercent}%</span>}
                  <YieldNote l={l} />
                </td>
                <td className="py-2 pr-3 text-right font-bold text-slate-900 dark:text-white">{q(l.plannedRawQty)}</td>
                <td className="py-2 pr-3 text-right text-slate-500">{l.wasteQty ? q(l.wasteQty) : '—'}</td>
                <td className="py-2 pr-3 text-right text-slate-500">{Array.isArray(l.restaurants) ? l.restaurants.length : '—'}</td>
              </tr>
              {/* several raw materials (Коул Слоу: cabbage + carrot, mix salad: three greens) */}
              {l.needs && l.needs.length > 1 &&
                l.needs.map((n: any) => (
                  <tr key={n.canonicalId} className="text-xs text-slate-500">
                    <td className="py-1 pl-4 pr-3">↳ {name(n.material)}</td>
                    <td />
                    <td />
                    <td className="py-1 pr-3 text-right">{q(n.needKg)}</td>
                    <td colSpan={2} />
                  </tr>
                ))}
            </React.Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-200 font-bold dark:border-dark-700">
            <td className="py-2 pr-3">Jami</td>
            <td className="py-2 pr-3 text-right">{q(totalPlan)}</td>
            <td />
            <td className="py-2 pr-3 text-right">{known.length ? q(totalRaw) : '—'}</td>
            <td className="py-2 pr-3 text-right text-slate-500">{known.length ? q(Math.max(0, totalRaw - known.reduce((n, l) => n + l.plannedQty, 0))) : '—'}</td>
            <td />
          </tr>
        </tfoot>
      </table>
      {lines.some((l) => l.yieldPercent == null) && (
        <p className="mt-2 text-xs text-slate-400">«foiz yo'q» — bu mahsulot oxirgi 45 kunda ishlab chiqarilmagan, skladdan olish miqdorini hisoblab bo'lmaydi.</p>
      )}
    </div>
  )
}

/** Warehouse stock against all upcoming plans: per day need, how many days it covers, what to order. */
function Coverage({ coverage }: { coverage: { planDates: string[]; rows: any[] } }) {
  const { lang } = useLanguage()
  const q = (n: number | null | undefined, unit = 'kg') => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
  if (!coverage?.rows?.length) return <p className="text-sm text-slate-500">Ochiq reja yo'q yoki xomashyo talabini hisoblab bo'lmadi (foiz yo'q).</p>
  const dates: string[] = coverage.planDates
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase text-slate-500">
            <th className="py-2 pr-3">Xomashyo</th>
            <th className="py-2 pr-3 text-right">Omborda</th>
            <th className="py-2 pr-3 text-right">Yo'lda</th>
            {dates.map((d) => (
              <th key={d} className="py-2 pr-3 text-right">
                {ddmm(d)}
              </th>
            ))}
            <th className="py-2 pr-3 text-right">Jami kerak</th>
            <th className="py-2 pr-3 text-right">Necha kunga yetadi</th>
            <th className="py-2 pr-3 text-right">Buyurtma kerak</th>
          </tr>
        </thead>
        <tbody>
          {coverage.rows.map((r) => (
            <tr key={r.canonicalId} className="border-t border-slate-100 dark:border-dark-800">
              <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                {name(r.material)}
                <div className="text-xs text-slate-400">{r.forProducts.map(name).join(', ')} uchun</div>
              </td>
              <td className="py-2 pr-3 text-right">{q(r.stockKg)}</td>
              <td className="py-2 pr-3 text-right text-slate-500">{r.incomingKg ? q(r.incomingKg) : '—'}</td>
              {r.days.map((d: any) => (
                <td key={d.date} className={`py-2 pr-3 text-right ${r.firstShortDate && d.date >= r.firstShortDate && d.needKg > 0 ? 'font-semibold text-red-600' : 'text-slate-600 dark:text-slate-300'}`}>
                  {d.needKg ? q(d.needKg) : '—'}
                </td>
              ))}
              <td className="py-2 pr-3 text-right font-semibold">{q(r.totalNeedKg)}</td>
              <td className="py-2 pr-3 text-right">
                {r.coverDays == null ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-dark-800 dark:text-slate-300">qoldiq noma'lum</span>
                ) : r.allCovered ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">hammasiga yetadi</span>
                ) : (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                    {r.coverDays} kun · {ddmm(r.firstShortDate)} dan yetmaydi
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 text-right">
                {r.orderKg == null ? '—' : r.orderKg > 0 ? <b className="text-red-600">{q(r.orderKg)}</b> : <span className="text-emerald-600">0</span>}
                {r.draft && <div className="text-[11px] text-blue-600">zayavka: {q(r.draft.quantity)}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const STATUS_UI: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Bajarilmagan', cls: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' },
  PARTIAL: { label: 'Kam qoplangan', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  COVERED: { label: 'Qoplangan', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
}

function RequestItemRow({ req, item, canEdit, onSave }: { req: any; item: any; canEdit: boolean; onSave: (body: Record<string, unknown>) => Promise<boolean> }) {
  const { lang } = useLanguage()
  const q = (n: number | null | undefined, unit = 'kg') => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
  const [status, setStatus] = useState<string>(item.status)
  const [covered, setCovered] = useState<string>(item.coveredKg != null ? String(item.coveredKg) : '')
  const [note, setNote] = useState<string>(item.note || '')
  const [saving, setSaving] = useState(false)
  const dirty = status !== item.status || (status === 'PARTIAL' && covered !== String(item.coveredKg ?? '')) || note !== (item.note || '')
  const ui = STATUS_UI[item.status]
  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-dark-750">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">{name(item.material)}</div>
          <div className="text-xs text-slate-500">
            kerak {q(item.needKg)} · omborda {q(item.stockKg)} · yetishmadi {item.shortageKg == null ? "noma'lum" : q(item.shortageKg)}
          </div>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ui.cls}`}>
          {ui.label}
          {item.status === 'PARTIAL' && item.coveredKg != null ? `: ${q(item.coveredKg)}` : ''}
        </span>
      </div>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${input} w-auto`}>
            <option value="PENDING">Bajarilmagan</option>
            <option value="PARTIAL">Kam qoplangan</option>
            <option value="COVERED">Qoplangan</option>
          </select>
          {status === 'PARTIAL' && <input inputMode="decimal" placeholder="Qoplangan kg" value={covered} onChange={(e) => setCovered(e.target.value)} className={`${input} w-32`} />}
          <input placeholder="Izoh (ixtiyoriy)" value={note} onChange={(e) => setNote(e.target.value)} className={`${input} min-w-[140px] flex-1`} />
          <button
            disabled={!dirty || saving}
            onClick={async () => {
              setSaving(true)
              await onSave({ action: 'shortage-status', requestId: req.id, canonicalId: item.canonicalId, status, coveredKg: covered, note })
              setSaving(false)
            }}
            className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            Saqlash
          </button>
        </div>
      ) : (
        item.note && <div className="text-sm text-slate-600 dark:text-slate-300">Izoh: {item.note}</div>
      )}
      {item.updatedBy && <div className="text-xs text-slate-400">{item.updatedBy} · {new Date(item.updatedAt).toLocaleString('uz-UZ')}</div>}
    </div>
  )
}

export default function DailyPlanBoard() {
  const { lang, formatUnit } = useLanguage()
  const q = (n: number | null | undefined, unit = 'kg') => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
  const kgUnit = formatUnit('kg')
  const [date, setDate] = useState<string>('')
  const [data, setData] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [showPlan, setShowPlan] = useState(false)
  const [closing, setClosing] = useState(false)
  const [showRequests, setShowRequests] = useState(false)
  const [pending, setPending] = useState<{ file: File; preview: any; planDate: string } | null>(null)
  const [form, setForm] = useState<Record<number, { actualQty: string; rawUsedQty: string; reason: string }>>({})
  const [note, setNote] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async (d?: string, silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [res, hist] = await Promise.all([
        fetch(`/api/production/daily-plan${d ? `?date=${d}` : ''}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/production/daily-plan?history=1', { cache: 'no-store' }).then((r) => r.json()),
      ])
      if (res.error) throw new Error(res.error)
      setData(res)
      setDate(res.date)
      setHistory(hist.days || [])
    } catch (e: any) {
      toast.error(e.message || 'Yuklab bo‘lmadi')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  // step 1: read the file; the plan date defaults to the shipment date written in it (plans can be days ahead)
  const upload = async (file: File) => {
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('preview', '1')
      const res = await fetch('/api/production/daily-plan', { method: 'POST', body: fd })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      setPending({ file, preview: j, planDate: j.planDate })
    } catch (e: any) {
      toast.error(e.message || 'Import xatosi')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  // step 2: save for the chosen date
  const confirmImport = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', pending.file)
      fd.append('planDate', pending.planDate)
      const res = await fetch('/api/production/daily-plan', { method: 'POST', body: fd })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      toast.success(`${dmy(j.planDate)} rejasi yuklandi: ${j.lines} ta mahsulot, ${j.restaurants} ta restoran${j.replaced ? ' (oldingi reja almashtirildi)' : ''}`)
      setPending(null)
      await load(j.planDate)
      setShowPlan(true) // the plan window opens right after the import
    } catch (e: any) {
      toast.error(e.message || 'Import xatosi')
    } finally {
      setBusy(false)
    }
  }

  const patch = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true)
    try {
      const res = await fetch('/api/production/daily-plan', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, ...body }) })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      toast.success(typeof j.drafts === 'number' && j.drafts > 0 ? `${ok}: ${j.drafts} ta zayavka Ta'minot buyurtmalariga tushdi` : ok)
      await load(date, true)
      return true
    } catch (e: any) {
      toast.error(e.message || 'Xato')
      return false
    } finally {
      setBusy(false)
    }
  }

  const openClose = () => {
    const f: typeof form = {}
    for (const l of data.lines) {
      f[l.id] = {
        actualQty: l.actualQty != null ? String(l.actualQty) : l.reportOutputKg != null ? String(l.reportOutputKg) : '',
        rawUsedQty: l.rawUsedQty != null ? String(l.rawUsedQty) : l.reportRawKg != null ? String(l.reportRawKg) : '',
        reason: l.reason || '',
      }
    }
    setForm(f)
    setNote('')
    setClosing(true)
  }

  const day = data?.day
  const lines: any[] = data?.lines || []
  const coverage = data?.coverage || { planDates: [], rows: [] }
  const short: any[] = coverage.rows.filter((r: any) => r.orderKg == null || r.orderKg > 0)
  const toOrder = coverage.rows.filter((r: any) => r.orderKg > 0)
  const requests: any[] = data?.requests || []
  const reqStats = requests.flatMap((r) => r.items).reduce(
    (a: { pending: number; partial: number; covered: number }, i: any) => ({
      pending: a.pending + (i.status === 'PENDING' ? 1 : 0),
      partial: a.partial + (i.status === 'PARTIAL' ? 1 : 0),
      covered: a.covered + (i.status === 'COVERED' ? 1 : 0),
    }),
    { pending: 0, partial: 0, covered: 0 }
  )
  const closed = day?.status === 'CLOSED'
  const canManage = !!data?.can?.manage

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Kunlik ishlab chiqarish rejasi</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <CalendarDays size={16} />
            <input type="date" value={date} onChange={(e) => load(e.target.value)} className={`${input} w-auto`} />
          </label>
          {canManage && (
            <>
              <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              <button disabled={busy} onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} Zayavkani import qilish
              </button>
            </>
          )}
        </div>
      </div>

      {coverage.planDates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase text-slate-400">Ochiq rejalar:</span>
          {coverage.planDates.map((d: string) => (
            <button
              key={d}
              onClick={() => load(d)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${d === date ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-dark-900 dark:text-slate-300 dark:hover:bg-dark-800'}`}
            >
              {dmy(d)}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className={`${card} flex items-center gap-2 text-slate-500`}>
          <Loader2 size={16} className="animate-spin" /> Yuklanmoqda…
        </div>
      ) : !day ? (
        <div className={`${card} text-sm text-slate-500`}>
          {dmy(date)} uchun reja yuklanmagan.{canManage ? ' KFC zayavka faylini (.xlsx) import qiling.' : ''}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className={card}>
              <div className="text-xs text-slate-500">Reja jami</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">{q(lines.reduce((n, l) => n + l.plannedQty, 0))}</div>
            </div>
            <div className={card}>
              <div className="text-xs text-slate-500">Holat</div>
              <div className={`text-2xl font-bold ${closed ? 'text-emerald-600' : 'text-amber-600'}`}>{closed ? 'Yopilgan' : 'Ochiq'}</div>
              {closed && <div className="text-xs text-slate-400">{day.closedBy} · {new Date(day.closedAt).toLocaleString('uz-UZ')}</div>}
            </div>
            <button type="button" onClick={() => setShowRequests(true)} className={`${card} text-left transition hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700`}>
              <div className="text-xs text-slate-500">Yetishmaydigan xomashyo</div>
              <div className={`text-2xl font-bold ${toOrder.length ? 'text-red-600' : 'text-emerald-600'}`}>{toOrder.length}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                {requests.length === 0 ? (
                  <span className="text-slate-400">Ta'minotga yuborilmagan</span>
                ) : (
                  <>
                    <span className="text-slate-500">{requests.length} ta xabar</span>
                    {reqStats.pending > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">{reqStats.pending} bajarilmagan</span>}
                    {reqStats.partial > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">{reqStats.partial} kam qoplangan</span>}
                    {reqStats.covered > 0 && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{reqStats.covered} qoplangan</span>}
                  </>
                )}
              </div>
            </button>
            <div className={card}>
              <div className="text-xs text-slate-500">Brak (ishlab chiqarish)</div>
              {(() => {
                const b = lines.filter((l) => l.brakQty != null)
                const brak = b.reduce((n, l) => n + l.brakQty, 0)
                const raw = b.reduce((n, l) => n + (l.rawUsedQty || 0), 0)
                return (
                  <>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white">{b.length ? q(brak) : '—'}</div>
                    {b.length > 0 && raw > 0 && <div className="text-xs text-slate-400">{Math.round((brak / raw) * 1000) / 10}% xomashyodan</div>}
                  </>
                )
              })()}
            </div>
          </div>

          <div className={card}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900 dark:text-white">{closed ? 'Reja va haqiqiy natija' : 'Bugungi reja'}</h2>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setShowPlan(true)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-dark-700 dark:hover:bg-dark-800">
                  Reja oynasi
                </button>
                {canManage && !closed && (
                  <button disabled={busy} onClick={openClose} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    <Lock size={15} /> Kunni yopish
                  </button>
                )}
                {closed && data?.can?.reopen && (
                  <button disabled={busy} onClick={() => patch({ action: 'reopen' }, 'Reja qayta ochildi')} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 dark:border-dark-700 dark:hover:bg-dark-800">
                    <Unlock size={15} /> Qayta ochish
                  </button>
                )}
              </div>
            </div>
            {closed ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="py-2 pr-3">Mahsulot</th>
                      <th className="py-2 pr-3 text-right">Reja</th>
                      <th className="py-2 pr-3 text-right">Haqiqiy</th>
                      <th className="py-2 pr-3 text-right">Farq</th>
                      <th className="py-2 pr-3 text-right">Skladdan kerak edi</th>
                      <th className="py-2 pr-3 text-right">Olindi</th>
                      <th className="py-2 pr-3 text-right">Ko'p olindi</th>
                      <th className="py-2 pr-3 text-right">Chiqish % (reja → haqiqiy)</th>
                      <th className="py-2 pr-3 text-right">Brak</th>
                      <th className="py-2 pr-3">Sabab</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} className="border-t border-slate-100 dark:border-dark-800">
                        <td className="py-2 pr-3 font-semibold">{name(l.product)}</td>
                        <td className="py-2 pr-3 text-right">{q(l.plannedQty, l.unit)}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{q(l.actualQty, l.unit)}</td>
                        <td className={`py-2 pr-3 text-right font-semibold ${l.varianceQty < 0 ? 'text-red-600' : l.varianceQty > 0 ? 'text-emerald-600' : ''}`}>
                          {l.varianceQty == null ? '—' : `${l.varianceQty > 0 ? '+' : ''}${q(l.varianceQty, l.unit)}`}
                        </td>
                        <td className="py-2 pr-3 text-right">{q(l.plannedRawQty)}</td>
                        <td className="py-2 pr-3 text-right">{q(l.rawUsedQty)}</td>
                        <td className={`py-2 pr-3 text-right font-semibold ${l.overTakePercent > 0 ? 'text-red-600' : l.overTakePercent < 0 ? 'text-emerald-600' : ''}`}>{pct(l.overTakePercent)}</td>
                        <td className="py-2 pr-3 text-right">
                          {l.yieldPercent ?? '—'}% → <b>{l.actualYieldPercent ?? '—'}%</b>
                        </td>
                        <td className="py-2 pr-3 text-right">{l.brakQty == null ? '—' : `${q(l.brakQty)} (${l.brakPercent}%)`}</td>
                        <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{l.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {day.closeNote && <p className="mt-2 text-sm text-slate-500">Izoh: {day.closeNote}</p>}
              </div>
            ) : (
              <PlanTable lines={lines} />
            )}
          </div>

          <div className={card}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900 dark:text-white">
                Ombor qoldig'i va rejalar{coverage.planDates.length > 1 ? ` (${coverage.planDates.length} kunlik)` : ''}
              </h2>
              {canManage && short.length > 0 && (
                <button disabled={busy} onClick={() => patch({ action: 'notify' }, "Ta'minotga yuborildi")} className="flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                  <Send size={15} /> Ta'minotga yuborish
                </button>
              )}
            </div>
            <Coverage coverage={coverage} />
          </div>
        </>
      )}

      <div className={card}>
        <h2 className="mb-3 font-bold text-slate-900 dark:text-white">Reja / haqiqiy — oy bo'yicha</h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">Bu oyda reja yo'q.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Sana</th>
                  <th className="py-2 pr-3 text-right">Reja</th>
                  <th className="py-2 pr-3 text-right">Haqiqiy</th>
                  <th className="py-2 pr-3 text-right">Bajarilish</th>
                  <th className="py-2 pr-3 text-right">Skladdan (reja → olindi)</th>
                  <th className="py-2 pr-3 text-right">Ko'p olindi</th>
                  <th className="py-2 pr-3 text-right">Brak</th>
                  <th className="py-2 pr-3">Holat</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.planDate} onClick={() => load(h.planDate)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-dark-800 dark:hover:bg-dark-850">
                    <td className="py-2 pr-3 font-medium">{dmy(h.planDate)}</td>
                    <td className="py-2 pr-3 text-right">{q(h.plannedQty)}</td>
                    <td className="py-2 pr-3 text-right">{q(h.actualQty)}</td>
                    <td className={`py-2 pr-3 text-right font-semibold ${h.completionPercent == null ? '' : h.completionPercent < 99 ? 'text-red-600' : h.completionPercent > 101 ? 'text-blue-600' : 'text-emerald-600'}`}>
                      {h.completionPercent == null ? '—' : `${h.completionPercent}%`}
                    </td>
                    <td className="py-2 pr-3 text-right">{h.plannedRawQty == null ? '—' : `${q(h.plannedRawQty)} → ${q(h.rawUsedQty)}`}</td>
                    <td className={`py-2 pr-3 text-right font-semibold ${h.overTakePercent > 0 ? 'text-red-600' : h.overTakePercent < 0 ? 'text-emerald-600' : ''}`}>{pct(h.overTakePercent)}</td>
                    <td className="py-2 pr-3 text-right">{h.brakQty == null ? '—' : `${q(h.brakQty)} (${h.brakPercent ?? '—'}%)`}</td>
                    <td className="py-2 pr-3">{h.status === 'CLOSED' ? 'Yopilgan' : 'Ochiq'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showPlan && day && (
        <Modal title={`${day.planDate === data?.today ? 'Bugungi reja' : 'Reja'} — ${dmy(day.planDate)}`} onClose={() => setShowPlan(false)} wide>
          <p className="text-sm text-slate-500">
            {day.customer} zayavkasi · jo'natish {dmy(day.shipDate)} · {day.sourceFile}
          </p>
          <PlanTable lines={lines} />
          <h4 className="pt-2 font-semibold text-slate-900 dark:text-white">Ombor qoldig'i va barcha ochiq rejalar</h4>
          {short.length > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> Omborda yetarli emas: {short.map((s) => name(s.material)).join(', ')}
            </div>
          )}
          <Coverage coverage={coverage} />
          {canManage && short.length > 0 && (
            <button
              disabled={busy}
              onClick={async () => (await patch({ action: 'notify' }, "Ta'minotga yuborildi")) && setShowPlan(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Send size={16} /> Ta'minotga yuborish
            </button>
          )}
          {short.length === 0 && coverage.rows.length > 0 && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 size={16} /> Ombordagi xomashyo barcha ochiq rejalarga yetadi
            </div>
          )}
        </Modal>
      )}

      {pending && (
        <Modal title="Zayavkani import qilish" onClose={() => setPending(null)} wide>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-slate-50 p-3 text-sm dark:bg-dark-850">
              <div className="text-xs text-slate-500">Fayl</div>
              <div className="font-semibold">{pending.file.name}</div>
              <div className="text-xs text-slate-500">
                {pending.preview.customer} · {pending.preview.restaurants} ta restoran · jo'natish {dmy(pending.preview.shipDate) || '—'}
              </div>
            </div>
            <label className="text-xs text-slate-500">
              Qaysi kunning rejasi
              <input type="date" value={pending.planDate} onChange={(e) => setPending({ ...pending, planDate: e.target.value })} className={input} />
              <span className="mt-1 block">Fayldagi jo'natish sanasi avtomatik qo'yildi; kerak bo'lsa o'zgartiring.</span>
            </label>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {pending.preview.lines.map((l: any) => (
                <tr key={l.product} className="border-t border-slate-100 dark:border-dark-800">
                  <td className="py-1.5">{name(l.product)}</td>
                  <td className="py-1.5 text-right font-semibold">{q(l.plannedQty, l.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {coverage.planDates.includes(pending.planDate) && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle size={16} /> {dmy(pending.planDate)} uchun reja bor: yangi fayl uni almashtiradi.
            </div>
          )}
          <button
            disabled={busy || !pending.planDate}
            onClick={confirmImport}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} {dmy(pending.planDate)} rejasi sifatida saqlash
          </button>
        </Modal>
      )}

      {showRequests && (
        <Modal title={`Ta'minotga yuborilgan xabarlar — ${dmy(date)}`} onClose={() => setShowRequests(false)} wide>
          {requests.length === 0 ? (
            <p className="text-sm text-slate-500">Bu kun uchun Ta'minotga xabar yuborilmagan.</p>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-900 dark:text-white">{new Date(r.sentAt).toLocaleString('uz-UZ')}</span>
                  <span className="text-slate-500">yubordi: {r.sentBy}</span>
                </div>
                {r.items.map((i: any) => (
                  <RequestItemRow key={i.canonicalId} req={r} item={i} canEdit={canManage} onSave={(body) => patch(body, 'Holat saqlandi')} />
                ))}
              </div>
            ))
          )}
        </Modal>
      )}

      {closing && (
        <Modal title={`Kunni yopish — ${dmy(date)}`} onClose={() => setClosing(false)} wide>
          <p className="text-sm text-slate-500">
            Har bir mahsulot bo'yicha haqiqatda chiqqan tayyor mahsulot va skladdan olingan xomashyoni kiriting. Rejadan farq bo'lsa sababini yozing.
          </p>
          {lines.map((l) => {
            const f = form[l.id] || { actualQty: '', rawUsedQty: '', reason: '' }
            const actual = Number(String(f.actualQty).replace(',', '.'))
            const raw = Number(String(f.rawUsedQty).replace(',', '.'))
            const hasActual = f.actualQty !== '' && Number.isFinite(actual)
            const diff = hasActual && needsReason(l.plannedQty, actual)
            const brak = hasActual && f.rawUsedQty !== '' && raw > 0 && actual <= raw ? raw - actual : null
            const set = (k: keyof typeof f, v: string) => setForm((p) => ({ ...p, [l.id]: { ...f, [k]: v } }))
            return (
              <div key={l.id} className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-dark-750">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">{name(l.product)}</span>
                  <span className="text-right text-sm text-slate-500">
                    reja {q(l.plannedQty, l.unit)}
                    {l.plannedRawQty != null && (
                      <>
                        {' '}· skladdan {q(l.plannedRawQty)} ({l.yieldPercent}%)
                      </>
                    )}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-xs text-slate-500">
                    Haqiqiy chiqdi ({formatUnit(l.unit)})
                    <input inputMode="decimal" value={f.actualQty} onChange={(e) => set('actualQty', e.target.value)} className={input} />
                  </label>
                  <label className="text-xs text-slate-500">
                    Skladdan olindi ({kgUnit})
                    <input inputMode="decimal" value={f.rawUsedQty} onChange={(e) => set('rawUsedQty', e.target.value)} className={input} />
                  </label>
                </div>
                {hasActual && (
                  <div className="text-xs text-slate-500">
                    Farq: <b className={actual < l.plannedQty ? 'text-red-600' : 'text-emerald-600'}>{actual - l.plannedQty > 0 ? '+' : ''}{q(actual - l.plannedQty, l.unit)}</b>
                    {brak != null && (
                      <>
                        {' '}· Brak: <b>{q(brak)}</b> · Chiqish: <b>{Math.round((actual / raw) * 1000) / 10}%</b>
                        {l.yieldPercent != null && <> (reja {l.yieldPercent}%)</>}
                      </>
                    )}
                    {f.rawUsedQty !== '' && raw > 0 && l.plannedRawQty > 0 && (() => {
                      const ot = Math.round(((raw - l.plannedRawQty) / l.plannedRawQty) * 1000) / 10
                      return (
                        <>
                          {' '}· Skladdan: <b className={ot > 0 ? 'text-red-600' : 'text-emerald-600'}>{ot > 0 ? `+${ot}% ko'p olindi` : ot < 0 ? `${ot}% kam olindi` : 'rejadagidek'}</b>
                        </>
                      )
                    })()}
                  </div>
                )}
                {diff && (
                  <input placeholder="Nega rejadan farq bor? (majburiy)" value={f.reason} onChange={(e) => set('reason', e.target.value)} className={`${input} ${f.reason.trim() ? '' : 'border-amber-400'}`} />
                )}
              </div>
            )
          })}
          <textarea placeholder="Umumiy izoh (ixtiyoriy)" value={note} onChange={(e) => setNote(e.target.value)} className={input} rows={2} />
          <button
            disabled={busy}
            onClick={async () => {
              const ok = await patch({ action: 'close', note, lines: lines.map((l) => ({ id: l.id, ...form[l.id] })) }, 'Kun yopildi, brak hisoblandi')
              if (ok) setClosing(false)
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />} Saqlash va rejani yopish
          </button>
        </Modal>
      )}
    </div>
  )
}
