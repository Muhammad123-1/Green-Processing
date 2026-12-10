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
import { AlertTriangle, BarChart3, CalendarCheck, CalendarDays, CalendarX, CheckCircle2, ClipboardList, FileUp, Loader2, Lock, Maximize2, Send, Store, Target, Trash2, Unlock, Warehouse, X } from 'lucide-react'
import { Badge, EmptyState, PageHeader, SectionCard, StatCard, TD, TH, THEAD, TR } from '@/components/common/PageKit'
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
/** waste as a share of the raw taken (the factory's «отход = склад × %»); null when the raw is unknown */
const wastePct = (l: any): number | null => (l.plannedRawQty > 0 && l.wasteQty != null ? Math.round((l.wasteQty / l.plannedRawQty) * 1000) / 10 : null)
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
          <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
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
                <td className="py-2 pr-3 text-right text-slate-500">
                  {l.wasteQty ? q(l.wasteQty) : '—'}
                  {wastePct(l) != null && l.wasteQty > 0 && <div className="text-[11px] text-slate-400">{wastePct(l)}%</div>}
                </td>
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

/**
 * Who gets how much: the request file turned on its side so it fits a screen — restaurants in rows, products
 * across, totals on both edges. A restaurant ordered on the Tashkent sheet but made with the regions (Ургенч)
 * is shown greyed and is not in the totals, as in the factory's own working.
 */
function RestaurantMatrix({ lines }: { lines: any[] }) {
  const cols = lines.filter((l) => Array.isArray(l.restaurants) && l.restaurants.length > 0)
  if (!cols.length) return <p className="text-sm text-slate-500">Bu rejada restoranlar bo'yicha taqsimot yo'q.</p>
  const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('uz-UZ')
  const rows: { key: string; name: string; code: string | null; withRegions: boolean; qty: number[] }[] = []
  cols.forEach((l, i) => {
    for (const r of l.restaurants as any[]) {
      const key = `${String(r.name).trim().toLowerCase()}|${r.withRegions ? 'reg' : ''}`
      let row = rows.find((x) => x.key === key)
      if (!row) rows.push((row = { key, name: String(r.name).trim(), code: r.code || null, withRegions: Boolean(r.withRegions), qty: cols.map(() => 0) }))
      row.qty[i] += Number(r.qty) || 0
    }
  })
  const counted = rows.filter((r) => !r.withRegions)
  const colTotal = cols.map((_, i) => counted.reduce((n, r) => n + r.qty[i], 0))
  const grand = colTotal.reduce((a, b) => a + b, 0)
  const sticky = 'sticky left-0 z-10 bg-white dark:bg-dark-900'
  return (
    <div className="max-h-[60vh] overflow-auto rounded-2xl border border-slate-200 dark:border-dark-750">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-20 bg-slate-50 dark:bg-dark-850">
          <tr className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <th className={`${sticky} !bg-slate-50 px-3 py-2 text-left dark:!bg-dark-850`}>Restoran ({counted.length})</th>
            {cols.map((l) => (
              <th key={l.product} className="whitespace-nowrap px-3 py-2 text-right">
                {name(l.product)}
              </th>
            ))}
            <th className="px-3 py-2 text-right">Jami</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const total = r.qty.reduce((a, b) => a + b, 0)
            return (
              <tr key={r.key} className={`border-t border-slate-100 dark:border-dark-800 ${r.withRegions ? 'text-slate-400' : ''}`}>
                <td className={`${sticky} whitespace-nowrap px-3 py-1.5`}>
                  <span className={r.withRegions ? '' : 'font-medium text-slate-900 dark:text-white'}>{r.name}</span>
                  {r.code && !r.name.toUpperCase().includes(r.code) && <span className="ml-1.5 font-mono text-[10px] text-slate-400">{r.code}</span>}
                  {r.withRegions && <span className="ml-1.5 text-[10px]">regionlar bilan</span>}
                </td>
                {r.qty.map((n, i) => (
                  <td key={i} className={`px-3 py-1.5 text-right tabular-nums ${n ? '' : 'text-slate-300 dark:text-dark-600'}`}>
                    {n ? fmt(n) : '—'}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{fmt(total)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot className="sticky bottom-0 bg-slate-50 dark:bg-dark-850">
          <tr className="border-t-2 border-slate-200 font-bold dark:border-dark-700">
            <td className={`${sticky} !bg-slate-50 px-3 py-2 dark:!bg-dark-850`}>Jami, kg</td>
            {colTotal.map((n, i) => (
              <td key={i} className="px-3 py-2 text-right tabular-nums text-blue-600">
                {fmt(n)}
              </td>
            ))}
            <td className="px-3 py-2 text-right tabular-nums">{fmt(grand)}</td>
          </tr>
          {cols.some((l) => l.yieldPercent != null) && (
            <>
              <tr className="text-xs text-slate-500">
                <td className={`${sticky} !bg-slate-50 px-3 py-1.5 dark:!bg-dark-850`}>Chiqish % (oxirgi kun)</td>
                {cols.map((l) => (
                  <td key={l.product} className="px-3 py-1.5 text-right tabular-nums">
                    {l.yieldPercent == null ? '—' : `${l.yieldPercent}%`}
                    {l.yieldDate && <span className="ml-1 text-[10px] text-slate-400">{ddmm(l.yieldDate)}</span>}
                  </td>
                ))}
                <td />
              </tr>
              <tr className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                <td className={`${sticky} !bg-slate-50 px-3 py-1.5 dark:!bg-dark-850`}>Skladdan olish</td>
                {cols.map((l) => (
                  <td key={l.product} className="px-3 py-1.5 text-right tabular-nums">
                    {l.plannedRawQty == null ? '—' : fmt(l.plannedRawQty)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {cols.every((l) => l.plannedRawQty != null) ? fmt(cols.reduce((n, l) => n + l.plannedRawQty, 0)) : '—'}
                </td>
              </tr>
              <tr className="text-xs text-slate-500">
                <td className={`${sticky} !bg-slate-50 px-3 py-1.5 dark:!bg-dark-850`}>Otxod</td>
                {cols.map((l) => (
                  <td key={l.product} className="px-3 py-1.5 text-right tabular-nums">
                    {l.wasteQty == null ? '—' : fmt(l.wasteQty)}
                    {wastePct(l) != null && l.wasteQty > 0 && <span className="ml-1 text-[10px] text-slate-400">{wastePct(l)}%</span>}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {cols.every((l) => l.wasteQty != null) ? fmt(cols.reduce((n, l) => n + l.wasteQty, 0)) : '—'}
                </td>
              </tr>
            </>
          )}
        </tfoot>
      </table>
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
          <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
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
  // the request workbook holds a sheet per day: the newest is read first, another can be picked
  const upload = async (file: File, sheet?: string, planDate?: string) => {
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('preview', '1')
      if (sheet) fd.append('sheet', sheet)
      // the % depends on the day: the last production day before it
      if (planDate) fd.append('planDate', planDate)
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
  const confirmImport = async (mode: 'replace' | 'add' = 'replace') => {
    if (!pending) return
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', pending.file)
      fd.append('planDate', pending.planDate)
      fd.append('mode', mode)
      if (pending.preview.sheetName) fd.append('sheet', pending.preview.sheetName)
      const res = await fetch('/api/production/daily-plan', { method: 'POST', body: fd })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      toast.success(`${dmy(j.planDate)} rejasi yuklandi: ${j.lines} ta mahsulot, ${j.restaurants} ta restoran${j.added ? " (mavjud rejaga qo'shildi)" : j.replaced ? ' (oldingi reja almashtirildi)' : ''}`)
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

  const brakLines = lines.filter((l) => l.brakQty != null)
  const brakKg = brakLines.reduce((n, l) => n + l.brakQty, 0)
  const brakRaw = brakLines.reduce((n, l) => n + (l.rawUsedQty || 0), 0)
  const btnGhost = 'flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-dark-700 dark:bg-dark-900 dark:text-slate-200 dark:hover:bg-dark-800 disabled:opacity-50'

  return (
    <div className="animate-enter space-y-5">
      <PageHeader
        chip="Ishlab chiqarish · Kunlik reja"
        chipIcon={CalendarCheck}
        tone="blue"
        title="Kunlik ishlab chiqarish rejasi"
        actions={
          <>
            <label className="relative flex items-center">
              <CalendarDays size={16} className="pointer-events-none absolute left-3 text-slate-400" />
              <input type="date" value={date} onChange={(e) => e.target.value && load(e.target.value)} className={`${input} w-auto pl-9`} />
            </label>
            {canManage && (
              <>
                <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                <button disabled={busy} onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50">
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} Zayavkani import qilish
                </button>
              </>
            )}
          </>
        }
      >
        {coverage.planDates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Ochiq rejalar</span>
            {coverage.planDates.map((d: string) => (
              <button
                key={d}
                onClick={() => load(d)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  d === date ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-dark-700 dark:bg-dark-900 dark:text-slate-300'
                }`}
              >
                {dmy(d)}
              </button>
            ))}
          </div>
        )}
      </PageHeader>

      {loading ? (
        <div className="flex items-center gap-2 rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-dark-750 dark:bg-dark-900">
          <Loader2 size={16} className="animate-spin" /> Yuklanmoqda…
        </div>
      ) : !day ? (
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
          <EmptyState icon={CalendarX} title={`${dmy(date)} uchun reja yuklanmagan`}>
            {canManage ? 'KFC zayavka faylini (.xlsx) «Zayavkani import qilish» tugmasi bilan yuklang.' : null}
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Reja jami" value={q(lines.reduce((n, l) => n + l.plannedQty, 0))} sub={`${lines.length} ta mahsulot · ${day.customer}`} icon={Target} tone="blue" onClick={() => setShowPlan(true)} />
            <StatCard
              label="Holat"
              value={closed ? 'Yopilgan' : 'Ochiq'}
              valueTone={closed ? 'emerald' : 'amber'}
              sub={closed ? `${day.closedBy} · ${new Date(day.closedAt).toLocaleString('uz-UZ')}` : `Jo'natish: ${dmy(day.shipDate)}`}
              icon={closed ? Lock : Unlock}
              tone={closed ? 'emerald' : 'amber'}
            />
            <StatCard
              label="Yetishmaydigan xomashyo"
              value={`${toOrder.length} ta`}
              valueTone={toOrder.length ? 'red' : 'emerald'}
              sub={
                requests.length === 0 ? (
                  "Ta'minotga yuborilmagan"
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {reqStats.pending > 0 && <Badge tone="red">{reqStats.pending} bajarilmagan</Badge>}
                    {reqStats.partial > 0 && <Badge tone="amber">{reqStats.partial} kam qoplangan</Badge>}
                    {reqStats.covered > 0 && <Badge tone="emerald">{reqStats.covered} qoplangan</Badge>}
                  </span>
                )
              }
              icon={AlertTriangle}
              tone="red"
              onClick={() => setShowRequests(true)}
            />
            <StatCard
              label="Brak (ishlab chiqarish)"
              value={brakLines.length ? q(brakKg) : '—'}
              sub={brakLines.length && brakRaw > 0 ? `${Math.round((brakKg / brakRaw) * 1000) / 10}% xomashyodan` : 'Kun yopilganda hisoblanadi'}
              icon={Trash2}
              tone="slate"
            />
          </div>

          <SectionCard
            title={closed ? 'Reja va haqiqiy natija' : day.planDate === data?.today ? 'Bugungi reja' : `${dmy(day.planDate)} rejasi`}
            icon={ClipboardList}
            tone="blue"
            actions={
              <>
                <button onClick={() => setShowPlan(true)} className={btnGhost}>
                  <Maximize2 size={15} /> Reja oynasi
                </button>
                {canManage && !closed && (
                  <button disabled={busy} onClick={openClose} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50">
                    <Lock size={15} /> Kunni yopish
                  </button>
                )}
                {closed && data?.can?.reopen && (
                  <button disabled={busy} onClick={() => patch({ action: 'reopen' }, 'Reja qayta ochildi')} className={btnGhost}>
                    <Unlock size={15} /> Qayta ochish
                  </button>
                )}
              </>
            }
          >
            {closed ? (
              <div className="-mx-4 -my-4 overflow-x-auto sm:-mx-5 sm:-my-5">
                <table className="w-full text-sm">
                  <thead className={THEAD}>
                    <tr className="text-left">
                      <th className={TH}>Mahsulot</th>
                      <th className={`${TH} text-right`}>Reja</th>
                      <th className={`${TH} text-right`}>Haqiqiy</th>
                      <th className={`${TH} text-right`}>Farq</th>
                      <th className={`${TH} text-right`}>Skladdan kerak edi</th>
                      <th className={`${TH} text-right`}>Olindi</th>
                      <th className={`${TH} text-right`}>Ko'p olindi</th>
                      <th className={`${TH} text-right`}>Chiqish % (reja → haqiqiy)</th>
                      <th className={`${TH} text-right`}>Brak</th>
                      <th className={TH}>Sabab</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} className={TR}>
                        <td className={`${TD} font-semibold text-slate-900 dark:text-white`}>{name(l.product)}</td>
                        <td className={`${TD} text-right`}>{q(l.plannedQty, l.unit)}</td>
                        <td className={`${TD} text-right font-semibold`}>{q(l.actualQty, l.unit)}</td>
                        <td className={`${TD} text-right font-semibold ${l.varianceQty < 0 ? 'text-red-600' : l.varianceQty > 0 ? 'text-emerald-600' : ''}`}>
                          {l.varianceQty == null ? '—' : `${l.varianceQty > 0 ? '+' : ''}${q(l.varianceQty, l.unit)}`}
                        </td>
                        <td className={`${TD} text-right`}>{q(l.plannedRawQty)}</td>
                        <td className={`${TD} text-right`}>{q(l.rawUsedQty)}</td>
                        <td className={`${TD} text-right font-semibold ${l.overTakePercent > 0 ? 'text-red-600' : l.overTakePercent < 0 ? 'text-emerald-600' : ''}`}>{pct(l.overTakePercent)}</td>
                        <td className={`${TD} text-right`}>
                          {l.yieldPercent ?? '—'}% → <b>{l.actualYieldPercent ?? '—'}%</b>
                        </td>
                        <td className={`${TD} text-right`}>{l.brakQty == null ? '—' : `${q(l.brakQty)} (${l.brakPercent}%)`}</td>
                        <td className={`${TD} text-slate-600 dark:text-slate-300`}>{l.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {day.closeNote && <p className="px-4 py-3 text-sm text-slate-500 sm:px-5">Izoh: {day.closeNote}</p>}
              </div>
            ) : (
              <PlanTable lines={lines} />
            )}
          </SectionCard>

          {lines.some((l: any) => Array.isArray(l.restaurants) && l.restaurants.length > 0) && (
            <SectionCard title="Qaysi restoranga qancha" icon={Store} tone="blue">
              <div className="p-4 sm:p-5">
                <RestaurantMatrix lines={lines} />
              </div>
            </SectionCard>
          )}

          <SectionCard
            title={`Ombor qoldig'i va rejalar${coverage.planDates.length > 1 ? ` (${coverage.planDates.length} kunlik)` : ''}`}
            icon={Warehouse}
            tone="emerald"
            actions={
              canManage && short.length > 0 ? (
                <button disabled={busy} onClick={() => patch({ action: 'notify' }, "Ta'minotga yuborildi")} className="flex items-center gap-2 rounded-xl bg-red-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50">
                  <Send size={15} /> Ta'minotga yuborish
                </button>
              ) : undefined
            }
          >
            <Coverage coverage={coverage} />
          </SectionCard>
        </>
      )}

      <SectionCard title="Reja / haqiqiy — oy bo'yicha" icon={BarChart3} tone="indigo" flush>
        {history.length === 0 ? (
          <EmptyState icon={BarChart3} title="Bu oyda reja yo'q" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                <tr className="text-left">
                  <th className={TH}>Sana</th>
                  <th className={`${TH} text-right`}>Reja</th>
                  <th className={`${TH} text-right`}>Haqiqiy</th>
                  <th className={`${TH} text-right`}>Bajarilish</th>
                  <th className={`${TH} text-right`}>Skladdan (reja → olindi)</th>
                  <th className={`${TH} text-right`}>Ko'p olindi</th>
                  <th className={`${TH} text-right`}>Brak</th>
                  <th className={`${TH} text-center`}>Holat</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr
                    key={h.planDate}
                    onClick={() => load(h.planDate)}
                    className={`${TR} cursor-pointer hover:bg-slate-50 dark:hover:bg-dark-850 ${h.planDate === date ? 'bg-blue-50/60 dark:bg-blue-950/20' : ''}`}
                  >
                    <td className={`${TD} font-mono font-semibold text-slate-900 dark:text-white`}>{dmy(h.planDate)}</td>
                    <td className={`${TD} text-right`}>{q(h.plannedQty)}</td>
                    <td className={`${TD} text-right`}>{q(h.actualQty)}</td>
                    <td className={`${TD} text-right font-semibold ${h.completionPercent == null ? '' : h.completionPercent < 99 ? 'text-red-600' : h.completionPercent > 101 ? 'text-blue-600' : 'text-emerald-600'}`}>
                      {h.completionPercent == null ? '—' : `${h.completionPercent}%`}
                    </td>
                    <td className={`${TD} text-right`}>{h.plannedRawQty == null ? '—' : `${q(h.plannedRawQty)} → ${q(h.rawUsedQty)}`}</td>
                    <td className={`${TD} text-right font-semibold ${h.overTakePercent > 0 ? 'text-red-600' : h.overTakePercent < 0 ? 'text-emerald-600' : ''}`}>{pct(h.overTakePercent)}</td>
                    <td className={`${TD} text-right`}>{h.brakQty == null ? '—' : `${q(h.brakQty)} (${h.brakPercent ?? '—'}%)`}</td>
                    <td className={`${TD} text-center`}>{h.status === 'CLOSED' ? <Badge tone="emerald" icon={Lock}>Yopilgan</Badge> : <Badge tone="amber">Ochiq</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {showPlan && day && (
        <Modal title={`${day.planDate === data?.today ? 'Bugungi reja' : 'Reja'} — ${dmy(day.planDate)}`} onClose={() => setShowPlan(false)} wide>
          <p className="text-sm text-slate-500">
            {day.customer} zayavkasi · jo'natish {dmy(day.shipDate)} · {day.sourceFile}
          </p>
          <PlanTable lines={lines} />
          {lines.some((l: any) => Array.isArray(l.restaurants) && l.restaurants.length > 0) && (
            <>
              <h4 className="pt-2 font-semibold text-slate-900 dark:text-white">Qaysi restoranga qancha</h4>
              <RestaurantMatrix lines={lines} />
            </>
          )}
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
              <input
                type="date"
                value={pending.planDate}
                disabled={busy}
                onChange={(e) => {
                  setPending({ ...pending, planDate: e.target.value })
                  if (/^20\d\d-\d\d-\d\d$/.test(e.target.value)) upload(pending.file, pending.preview.sheetName || undefined, e.target.value)
                }}
                className={input}
              />
              <span className="mt-1 block">Fayldagi sana avtomatik qo'yildi; kerak bo'lsa o'zgartiring.</span>
            </label>
          </div>
          {pending.preview.sheets?.length > 1 && (
            <label className="block text-xs text-slate-500">
              Varaq (faylda {pending.preview.sheets.length} ta kunlik zayavka bor)
              <select value={pending.preview.sheetName || ''} disabled={busy} onChange={(e) => upload(pending.file, e.target.value)} className={input}>
                {pending.preview.sheets.map((sh: any) => (
                  <option key={sh.name} value={sh.name}>
                    {sh.name} · {sh.regions ? 'Regionlar' : 'Toshkent'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {pending.preview.lines.map((l: any) => (
              <div key={l.product} className="rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-dark-850">
                <div className="text-xs text-slate-500">{name(l.product)}</div>
                <div className="font-bold text-blue-600">{q(l.plannedQty, l.unit)}</div>
                <div className="text-[11px] text-slate-500">
                  {l.yieldSource === 'NO_LOSS' ? "ko'kat: foizsiz" : l.yieldPercent == null ? "foiz yo'q" : `${l.yieldPercent}% · ${ddmm(l.yieldDate)} dagi chiqish`}
                </div>
                {l.plannedRawQty != null && (
                  <div className="text-[11px] text-slate-500">
                    skladdan <b className="text-slate-700 dark:text-slate-200">{q(l.plannedRawQty)}</b>
                    {l.wasteQty > 0 && ` · otxod ${q(l.wasteQty)}`}
                  </div>
                )}
              </div>
            ))}
          </div>
          <RestaurantMatrix lines={pending.preview.lines} />
          {pending.preview.existing === 'CLOSED' ? (
            <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
              <Lock size={16} /> {dmy(pending.planDate)} rejasi yopilgan: boshqa sana tanlang.
            </div>
          ) : pending.preview.existing ? (
            <>
              <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle size={16} className="shrink-0" /> {dmy(pending.planDate)} uchun reja bor ({pending.preview.existingSource || 'fayl'}). Almashtirasizmi yoki ustiga qo'shasizmi (masalan, Regionlar + Toshkent bir kunda)?
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <button disabled={busy || !pending.planDate} onClick={() => confirmImport('add')} className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} Rejaga qo'shish
                </button>
                <button disabled={busy || !pending.planDate} onClick={() => confirmImport('replace')} className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-dark-700 dark:text-slate-200 dark:hover:bg-dark-800">
                  Almashtirish
                </button>
              </div>
            </>
          ) : (
            <button
              disabled={busy || !pending.planDate}
              onClick={() => confirmImport('replace')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} {dmy(pending.planDate)} rejasi sifatida saqlash
            </button>
          )}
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
