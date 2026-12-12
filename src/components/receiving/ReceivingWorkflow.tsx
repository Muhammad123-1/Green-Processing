'use client'

/**
 * Qabul va elektron nakladnoy:
 *   Qabul topshiriqlari — Ta'minot kiritgan xarid buyurtmalari (ZK-…), qog'oz nakladnoy kabi guruhlangan;
 *                         Zavsklad kelgan miqdorni tortib kiritadi va tasdiqlaydi (shundan keyin omborga kirim)
 *   Farqlar             — miqdor / narx farqi bo'lgan qabullar; Ta'minot yoki Direktor hal qiladi
 *   Nakladnoylar        — tasdiqlangan elektron nakladnoylar (Direktor, moliya, buxgalteriya ko'radi)
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, ClipboardList, Clock, FileText, Loader2, Plus, Printer, Search, Truck, Wallet, X } from 'lucide-react'
import { toast } from 'sonner'
import { toUzLatin } from '@/lib/cyrillicToUz'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { localizeUnit } from '@/lib/units'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { ScrollSentinel, useVisibleCount } from '@/components/common/InfiniteScroll'
import { Badge, EmptyState, PageHeader, PillTabs, StatCard, TD, TH, THEAD, TR, type Tone } from '@/components/common/PageKit'
import { tashkentDate } from '@/lib/reportPeriod'
import { lineSum, purchaseTotal } from '@/lib/purchaseOrder'
import PurchaseOrderModal from './PurchaseOrderModal'

type Tab = 'tasks' | 'discrepancies' | 'receipts'

interface Data {
  role: string
  can: { receive: boolean; resolve: boolean; amounts: boolean; order: boolean }
  summary: { tasks: number; discrepancies: number; confirmed: number; totalAmount: number | null; unpriced: number }
  tasks: any[]
  discrepancies: any[]
  receipts: any[]
}

const money = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n).toLocaleString('uz-UZ')} so‘m`)
const qty = (n: number | null | undefined, unit = 'kg', lang = 'uz') => (n == null ? '—' : `${(Math.round(n * 1000) / 1000).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
const dmy = (v: unknown) => String(v || '').slice(0, 10).split('-').reverse().join('.')
const product = (n: string) => getLocalizedName(n, 'uz')
const latin = (n: string | null | undefined) => (n ? toUzLatin(n) : '—')

const input =
  'w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500'

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <div onClick={onClose} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm print:hidden">
      <div onClick={(e) => e.stopPropagation()} className={`w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} max-h-[92vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-dark-750 dark:bg-dark-900`}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-dark-800">
          <h3 className="font-black text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} aria-label="close" className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-dark-800">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
      </div>
    </div>,
    document.body
  )
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  )
}

/** Accepted (came − rejected) against ordered, while it is being typed. */
function DiffCell({ ordered, came, rejected, unit }: { ordered: number; came: string; rejected: string; unit: string }) {
  const { lang } = useLanguage()
  const num = (s: string) => Number(s.trim().replace(/\s/g, '').replace(',', '.'))
  const diff = came.trim() ? Math.round((num(came) - num(rejected) - ordered) * 1000) / 1000 : NaN
  return (
    <td className={`whitespace-nowrap p-2.5 text-right font-mono font-semibold ${!diff ? 'text-slate-500' : 'text-red-600 dark:text-red-400'}`}>
      {Number.isNaN(diff) ? '—' : diff === 0 ? "yo'q" : `${diff > 0 ? '+' : '−'}${qty(Math.abs(diff), unit, lang)}`}
    </td>
  )
}

/** Step 4: Zavsklad checks a purchase order line by line: what came is weighed and confirmed; a line left
 *  empty has not come yet and keeps waiting. */
function ReceiveModal({ group, amounts, onClose, onDone }: { group: any; amounts: boolean; onClose: () => void; onDone: () => void }) {
  const { lang } = useLanguage()
  const lines: any[] = group.lines
  const [f, setF] = useState<Record<number, { actualQty: string; invoiceQty: string; rejectedQty: string }>>(() =>
    Object.fromEntries(lines.map((l) => [l.id, { actualQty: '', invoiceQty: '', rejectedQty: '' }]))
  )
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (id: number, k: 'actualQty' | 'invoiceQty' | 'rejectedQty', v: string) => setF((p) => ({ ...p, [id]: { ...p[id], [k]: v } }))
  const filled = lines.filter((l) => f[l.id]?.actualQty.trim())
  const submit = async () => {
    setSaving(true)
    const ok: string[] = []
    const diff: string[] = []
    try {
      for (const l of filled) {
        const res = await fetch('/api/receiving', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: l.id, ...f[l.id], note }),
        })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(`${product(l.productName)}: ${j.error || 'Xatolik'}`)
        if (j.confirmed) ok.push(`${product(l.productName)} → ${j.receipt.number}`)
        else diff.push(`${product(l.productName)}: ${(j.discrepancies || []).map((d: any) => d.text).join('; ')}`)
      }
      if (ok.length) toast.success(`Omborga kirim qilindi: ${ok.join(', ')}`)
      if (diff.length) toast.warning(`Farq aniqlandi — Ta'minot hal qiladi: ${diff.join(' | ')}`)
      onDone()
    } catch (e: any) {
      toast.error(e.message)
      if (ok.length || diff.length) onDone()
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal wide title={`Qabul: ${group.purchaseNo || 'buyurtma #' + lines[0].id}`} onClose={onClose}>
      <div className="grid gap-1 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-dark-850 sm:grid-cols-3">
        <div>
          Kimdan: <b>{latin(group.supplierName)}</b>
        </div>
        <div>
          Kutilgan sana: <b>{dmy(group.expectedDate)}</b> {group.timeRange || ''}
        </div>
        {group.createdBy && (
          <div>
            Buyurtma berdi: <b>{latin(group.createdBy)}</b>
          </div>
        )}
        {group.notes && <div className="sm:col-span-3 text-slate-600 dark:text-slate-300">Izoh: {group.notes}</div>}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-750">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:bg-dark-850">
            <tr>
              <th className="p-2.5 text-left">Mahsulot</th>
              <th className="p-2.5 text-right">Buyurtma</th>
              {amounts && <th className="p-2.5 text-right">Narx</th>}
              {amounts && <th className="p-2.5 text-right">Summa</th>}
              <th className="w-28 p-2.5 text-right">Keldi (tortildi) *</th>
              <th className="w-28 p-2.5 text-right">Nakladnoyda</th>
              <th className="w-28 p-2.5 text-right">Yaroqsiz</th>
              <th className="p-2.5 text-right">Farq</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-t border-slate-100 dark:border-dark-800">
                <td className="p-2.5 font-semibold text-slate-900 dark:text-white">{product(l.productName)}</td>
                <td className="p-2.5 text-right font-mono">{qty(l.quantity, l.unit, lang)}</td>
                {amounts && <td className="p-2.5 text-right font-mono">{l.price != null ? money(l.price) : '—'}</td>}
                {amounts && <td className="p-2.5 text-right font-mono">{l.price != null ? money(lineSum(l.quantity, l.price)) : '—'}</td>}
                <td className="p-1.5">
                  <input className={`${input} text-right font-mono`} inputMode="decimal" placeholder={localizeUnit(l.unit, lang)} value={f[l.id].actualQty} onChange={(e) => set(l.id, 'actualQty', e.target.value)} />
                </td>
                <td className="p-1.5">
                  <input className={`${input} text-right font-mono`} inputMode="decimal" value={f[l.id].invoiceQty} onChange={(e) => set(l.id, 'invoiceQty', e.target.value)} />
                </td>
                <td className="p-1.5">
                  <input className={`${input} text-right font-mono`} inputMode="decimal" value={f[l.id].rejectedQty} onChange={(e) => set(l.id, 'rejectedQty', e.target.value)} />
                </td>
                <DiffCell ordered={l.quantity} came={f[l.id].actualQty} rejected={f[l.id].rejectedQty} unit={l.unit} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Field label="Izoh">
        <textarea className={input} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <p className="text-xs text-slate-500">
        «Keldi» ga tortilgan miqdorni yozing. Kelmagan mahsulot qatorini bo'sh qoldiring — u kutishda qoladi. Miqdor buyurtma bilan mos kelsa, elektron nakladnoy
        darhol yaratiladi va omborga kirim bo'ladi; farq bo'lsa, Ta'minot hal qilguncha omborga qo'shilmaydi. Partiya raqami avtomatik beriladi.
      </p>
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold dark:bg-dark-800">
          Bekor qilish
        </button>
        <button disabled={saving || !filled.length} onClick={submit} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {saving && <Loader2 size={16} className="animate-spin" />} Tasdiqlash ({filled.length} / {lines.length})
        </button>
      </div>
    </Modal>
  )
}

/** Step 5: Supply / director settles a difference. */
function ResolveModal({ r, onClose, onDone }: { r: any; onClose: () => void; onDone: () => void }) {
  const { lang } = useLanguage()
  const [f, setF] = useState({
    acceptedQty: String(Math.max(0, Math.round((r.actualQty - (r.rejectedQty || 0)) * 1000) / 1000)),
    unitPrice: r.unitPrice != null ? String(r.unitPrice) : '',
    note: '',
  })
  const [saving, setSaving] = useState(false)
  const send = async (action: 'resolve' | 'cancel') => {
    setSaving(true)
    try {
      const res = await fetch('/api/receiving', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, action, ...f }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      toast.success(action === 'resolve' ? `Elektron nakladnoy yaratildi: ${j.number}` : 'Yuk rad etildi, buyurtma bekor qilindi')
      onDone()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal title={`Farqni hal qilish: ${product(r.productName)}`} onClose={onClose}>
      <ul className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        {(r.discrepancies || []).map((d: any) => (
          <li key={d.code}>• {d.text}</li>
        ))}
      </ul>
      <div className="text-sm text-slate-600 dark:text-slate-300">
        Zavsklad: {latin(r.receivedBy)}
        {r.warehouseNote ? ` — «${r.warehouseNote}»` : ''}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Omborga kirim (${localizeUnit(r.unit, lang)})`} hint={`haqiqatda kelgan: ${qty(r.actualQty, r.unit, lang)}`}>
          <input className={input} inputMode="decimal" value={f.acceptedQty} onChange={(e) => setF({ ...f, acceptedQty: e.target.value })} />
        </Field>
        <Field label={`Xarid narxi (so‘m / ${localizeUnit(r.unit, lang)})`}>
          <input className={input} inputMode="decimal" value={f.unitPrice} onChange={(e) => setF({ ...f, unitPrice: e.target.value })} />
        </Field>
      </div>
      <Field label="Qanday hal qilindi *">
        <textarea className={input} rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Masalan: ta'minotchi bilan kelishildi, farq keyingi yetkazishda qoplanadi" />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <button disabled={saving || !f.note.trim()} onClick={() => send('cancel')} className="rounded-xl border border-red-300 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50">
          Yukni rad etish
        </button>
        <button disabled={saving || !f.note.trim()} onClick={() => send('resolve')} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {saving && <Loader2 size={16} className="animate-spin" />} Tasdiqlash va nakladnoy yaratish
        </button>
      </div>
    </Modal>
  )
}

/** Printable electronic nakladnoy (A4). */
function NakladnoyView({ r, amounts, onClose }: { r: any; amounts: boolean; onClose: () => void }) {
  const { lang } = useLanguage()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <div className="nak-print-root fixed inset-0 z-[100] overflow-auto bg-slate-950/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0">
      <style>{`@media print { body > *:not(.nak-print-root) { display: none !important; } @page { size: A4 portrait; margin: 14mm; } }`}</style>
      <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8 text-black shadow-2xl print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        <div className="mb-4 flex justify-end gap-2 print:hidden">
          <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white">
            <Printer size={16} /> Chop etish
          </button>
          <button onClick={onClose} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold">
            Yopish
          </button>
        </div>
        <div className="flex justify-between text-sm">
          <span>«Green Processing»</span>
          <span>Elektron nakladnoy</span>
        </div>
        <h1 className="mt-3 text-center text-xl font-bold">YUK XATI (NAKLADNOY) № {r.number || '—'}</h1>
        <p className="mb-5 text-center text-sm">Sana: {dmy(r.date)}</p>
        <table className="mb-5 w-full text-sm">
          <tbody>
            <tr><td className="py-1 pr-4 text-slate-600">Yetkazib beruvchi</td><td className="font-semibold">{latin(r.supplierName)}</td></tr>
            <tr><td className="py-1 pr-4 text-slate-600">Qabul qiluvchi</td><td className="font-semibold">«Green Processing» ombori</td></tr>
            <tr><td className="py-1 pr-4 text-slate-600">Buyurtma</td><td>#{r.orderId}</td></tr>
          </tbody>
        </table>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100">
              {['№', 'Mahsulot', 'Partiya', 'Buyurtma', 'Nakladnoyda', 'Haqiqatda', 'Yaroqsiz', 'Kirim', ...(amounts ? ['Narx', 'Summa'] : [])].map((h) => (
                <th key={h} className="border border-black px-2 py-1.5 text-center font-bold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-black px-2 py-1.5 text-center">1</td>
              <td className="border border-black px-2 py-1.5">{product(r.productName)}</td>
              <td className="border border-black px-2 py-1.5 text-center">{r.batch || '—'}</td>
              <td className="border border-black px-2 py-1.5 text-right">{qty(r.orderedQty, r.unit, lang)}</td>
              <td className="border border-black px-2 py-1.5 text-right">{qty(r.invoiceQty, r.unit, lang)}</td>
              <td className="border border-black px-2 py-1.5 text-right">{qty(r.actualQty, r.unit, lang)}</td>
              <td className="border border-black px-2 py-1.5 text-right">{qty(r.rejectedQty, r.unit, lang)}</td>
              <td className="border border-black px-2 py-1.5 text-right font-bold">{qty(r.acceptedQty, r.unit, lang)}</td>
              {amounts && <td className="border border-black px-2 py-1.5 text-right">{money(r.unitPrice)}</td>}
              {amounts && <td className="border border-black px-2 py-1.5 text-right font-bold">{money(r.totalAmount)}</td>}
            </tr>
          </tbody>
        </table>
        {r.resolutionNote && (
          <p className="mt-4 text-sm">
            <b>Farq bo‘yicha qaror:</b> {r.resolutionNote} ({latin(r.resolvedBy)})
          </p>
        )}
        <div className="mt-10 grid grid-cols-2 gap-10 text-sm">
          <div>Topshirdi (ta'minotchi): ____________________</div>
          <div>Qabul qildi (Zavsklad): {latin(r.receivedBy)} ________</div>
        </div>
      </div>
    </div>,
    document.body
  )
}

const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Kutilmoqda', tone: 'blue' },
  IN_TRANSIT: { label: "Yo'lda", tone: 'indigo' },
  SHIPPED: { label: "Jo'natilgan", tone: 'indigo' },
  DELAYED: { label: 'Kechikmoqda', tone: 'amber' },
}

export default function ReceivingWorkflow({ initialTab, embedded = false }: { initialTab?: Tab; embedded?: boolean }) {
  const { lang } = useLanguage()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>(initialTab || 'tasks')
  const [receiving, setReceiving] = useState<any>(null)
  const [resolving, setResolving] = useState<any>(null)
  const [viewing, setViewing] = useState<any>(null)
  const [ordering, setOrdering] = useState(false)
  const [search, setSearch] = useState('')
  const today = tashkentDate()

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/receiving', { cache: 'no-store' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      setData(j)
      setError('')
    } catch (e: any) {
      setError(e.message)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const rows = useMemo(() => {
    const list = !data ? [] : tab === 'tasks' ? data.tasks : tab === 'discrepancies' ? data.discrepancies : data.receipts
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter((r: any) => `${r.productName} ${product(r.productName)} ${r.supplierName || ''} ${latin(r.supplierName)} ${r.number || ''}`.toLowerCase().includes(q))
  }, [data, tab, search])
  const scroll = useVisibleCount(`${tab}|${search}`, rows.length)
  // tasks of one purchase order (ZK-…) stay together like the paper nakladnoy
  const taskGroups = useMemo(() => {
    if (tab !== 'tasks') return []
    const map = new Map<string, any>()
    for (const r of rows.slice(0, scroll.visible) as any[]) {
      const key = r.purchaseNo || `order:${r.id}`
      const g = map.get(key) || { key, purchaseNo: r.purchaseNo, supplierName: r.supplierName, expectedDate: r.expectedDate, timeRange: r.timeRange, createdBy: r.createdBy, notes: r.notes, lines: [] }
      g.lines.push(r)
      map.set(key, g)
    }
    return [...map.values()]
  }, [tab, rows, scroll.visible])

  const done = () => {
    setReceiving(null)
    setResolving(null)
    load()
  }

  const amounts = !!data?.can.amounts
  const overdue = (data?.tasks || []).filter((t: any) => String(t.expectedDate || '').slice(0, 10) < today).length
  const tabs: { id: Tab; label: string; icon: any; count?: number; alert?: boolean }[] = [
    { id: 'tasks', label: 'Qabul topshiriqlari', icon: Truck, count: data?.summary.tasks },
    { id: 'discrepancies', label: 'Farqlar', icon: AlertTriangle, count: data?.summary.discrepancies, alert: true },
    { id: 'receipts', label: 'Elektron nakladnoylar', icon: FileText, count: data?.summary.confirmed },
  ]

  return (
    <div className="animate-enter space-y-5">
      {!embedded && <PageHeader
        chip="Omborxona · Qabul"
        chipIcon={ClipboardList}
        title="Qabul va elektron nakladnoy"
        actions={
          data?.can.order ? (
            <button onClick={() => setOrdering(true)} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
              <Plus size={16} /> Yangi xarid buyurtmasi
            </button>
          ) : undefined
        }
      />}

      {data && !embedded && (
        <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${amounts ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          <StatCard
            label="Kutilayotgan yuklar"
            value={data.summary.tasks}
            sub={overdue ? <span className="font-semibold text-red-600">{overdue} tasi muddatidan o'tgan</span> : 'Ombor qabul qilishi kerak'}
            icon={Truck}
            tone="blue"
            onClick={() => setTab('tasks')}
          />
          <StatCard
            label="Hal qilinmagan farqlar"
            value={data.summary.discrepancies}
            valueTone={data.summary.discrepancies ? 'amber' : undefined}
            sub={data.summary.discrepancies ? "Ta'minot hal qilishi kerak" : "Farq yo'q"}
            icon={AlertTriangle}
            tone="amber"
            onClick={() => setTab('discrepancies')}
          />
          <StatCard label="Nakladnoylar" value={data.summary.confirmed} sub="Kirim qilingan yuklar" icon={FileText} tone="emerald" onClick={() => setTab('receipts')} />
          {amounts && (
            <StatCard
              label="Qabul qilingan qiymat"
              value={money(data.summary.totalAmount)}
              sub={data.summary.unpriced ? <span className="font-semibold text-amber-600">{data.summary.unpriced} ta nakladnoyda narx yo'q</span> : 'Nakladnoylar summasi'}
              icon={Wallet}
              tone="indigo"
            />
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-dark-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <PillTabs tabs={tabs} value={tab} onChange={setTab} />
          <div className="relative w-full sm:max-w-xs">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Mahsulot, ta'minotchi, nakladnoy №…" className={`${input} pl-9`} />
          </div>
        </div>

        {error && <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div>}
        {!data && !error && (
          <div className="flex items-center gap-2 p-6 text-sm text-slate-400">
            <Loader2 size={16} className="animate-spin" /> Yuklanmoqda…
          </div>
        )}

        {data && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                {tab === 'tasks' && (
                  <tr>
                    <th className={`${TH} text-left`}>Kutilgan sana</th>
                    <th className={`${TH} text-left`}>Mahsulot</th>
                    <th className={`${TH} text-left`}>Ta'minotchi</th>
                    <th className={`${TH} text-right`}>Buyurtma</th>
                    {amounts && <th className={`${TH} text-right`}>Narx</th>}
                    {amounts && <th className={`${TH} text-right`}>Summa</th>}
                    <th className={`${TH} text-center`}>Holat</th>
                  </tr>
                )}
                {tab === 'discrepancies' && (
                  <tr>
                    <th className={`${TH} text-left`}>Sana</th>
                    <th className={`${TH} text-left`}>Mahsulot</th>
                    <th className={`${TH} text-left`}>Ta'minotchi</th>
                    <th className={`${TH} text-left`}>Farq</th>
                    <th className={TH} />
                  </tr>
                )}
                {tab === 'receipts' && (
                  <tr>
                    <th className={`${TH} text-left`}>Nakladnoy</th>
                    <th className={`${TH} text-left`}>Sana</th>
                    <th className={`${TH} text-left`}>Mahsulot</th>
                    <th className={`${TH} text-left`}>Ta'minotchi</th>
                    <th className={`${TH} text-right`}>Kirim</th>
                    {amounts && <th className={`${TH} text-right`}>Summa</th>}
                    <th className={`${TH} text-center`}>Holat</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {tab === 'tasks' &&
                  taskGroups.map((g: any) => {
                    const late = String(g.expectedDate || '').slice(0, 10) < today
                    const total = purchaseTotal(g.lines.map((l: any) => ({ quantity: l.quantity, price: l.price ?? null })))
                    return (
                      <React.Fragment key={g.key}>
                        <tr className="border-t-2 border-slate-200 bg-slate-50/80 dark:border-dark-700 dark:bg-dark-850">
                          <td colSpan={amounts ? 7 : 5} className="px-4 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                                <span className="font-mono font-black text-blue-700 dark:text-blue-400">{g.purchaseNo || `#${g.lines[0].id}`}</span>
                                <span className="font-bold text-slate-900 dark:text-white">{g.supplierName ? latin(g.supplierName) : 'Ta\'minotchi belgilanmagan'}</span>
                                <span className="text-slate-500">{g.lines.length} ta mahsulot</span>
                                {amounts && total > 0 && <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">jami {money(total)}</span>}
                                {g.createdBy && <span className="text-xs text-slate-400">kiritdi: {latin(g.createdBy)}</span>}
                              </div>
                              {data.can.receive && (
                                <button onClick={() => setReceiving(g)} className="whitespace-nowrap rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700">
                                  Qabul qilish
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {g.lines.map((r: any) => {
                          const st = ORDER_STATUS[r.status] || { label: r.status, tone: 'slate' as Tone }
                          return (
                            <tr key={r.id} className={TR}>
                              <td className={TD}>
                                <div className="font-mono font-semibold text-slate-900 dark:text-white">{dmy(r.expectedDate)}</div>
                                {r.timeRange && <div className="text-xs text-slate-400">{r.timeRange}</div>}
                              </td>
                              <td className={`${TD} font-semibold text-slate-900 dark:text-white`}>{product(r.productName)}</td>
                              <td className={TD}>{r.supplierName ? latin(r.supplierName) : <span className="text-slate-400">Belgilanmagan</span>}</td>
                              <td className={`${TD} text-right font-mono font-semibold`}>{qty(r.quantity, r.unit, lang)}</td>
                              {amounts && <td className={`${TD} text-right font-mono`}>{r.hasPrice ? money(r.price) : <Badge tone="amber">Narx kiritilmagan</Badge>}</td>}
                              {amounts && <td className={`${TD} text-right font-mono`}>{r.hasPrice ? money(lineSum(r.quantity, r.price)) : '—'}</td>}
                              <td className={`${TD} text-center`}>
                                {late ? <Badge tone="red" icon={Clock}>Muddati o'tgan</Badge> : <Badge tone={st.tone}>{st.label}</Badge>}
                              </td>
                            </tr>
                          )
                        })}
                      </React.Fragment>
                    )
                  })}
                {tab !== 'tasks' && rows.slice(0, scroll.visible).map((r: any) => {
                  if (tab === 'discrepancies') {
                    return (
                      <tr key={r.id} className={TR}>
                        <td className={`${TD} font-mono`}>{dmy(r.date)}</td>
                        <td className={`${TD} font-semibold text-slate-900 dark:text-white`}>{product(r.productName)}</td>
                        <td className={TD}>{latin(r.supplierName)}</td>
                        <td className={TD}>
                          <div className="flex flex-wrap gap-1">
                            {(r.discrepancies || []).map((d: any) => (
                              <Badge key={d.code} tone="amber">{d.text}</Badge>
                            ))}
                          </div>
                        </td>
                        <td className={`${TD} text-right`}>
                          {data.can.resolve ? (
                            <button onClick={() => setResolving(r)} className="whitespace-nowrap rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600">
                              Hal qilish
                            </button>
                          ) : (
                            <span className="whitespace-nowrap text-xs text-slate-400">Ta'minot hal qiladi</span>
                          )}
                        </td>
                      </tr>
                    )
                  }
                  return (
                    <tr
                      key={r.id}
                      onClick={() => r.status === 'CONFIRMED' && setViewing(r)}
                      className={`${TR} ${r.status === 'CONFIRMED' ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-dark-850' : ''}`}
                    >
                      <td className={`${TD} font-mono font-bold text-blue-700 dark:text-blue-400`}>{r.number || '—'}</td>
                      <td className={`${TD} font-mono`}>{dmy(r.date)}</td>
                      <td className={`${TD} font-semibold text-slate-900 dark:text-white`}>{product(r.productName)}</td>
                      <td className={TD}>{latin(r.supplierName)}</td>
                      <td className={`${TD} text-right font-mono`}>{qty(r.acceptedQty, r.unit, lang)}</td>
                      {amounts && <td className={`${TD} text-right font-mono font-bold`}>{money(r.totalAmount)}</td>}
                      <td className={`${TD} text-center`}>
                        {r.status === 'CONFIRMED' ? <Badge tone="emerald" icon={CheckCircle2}>Kirim qilindi</Badge> : <Badge tone="red">Rad etildi</Badge>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!rows.length && (
              <EmptyState
                icon={tab === 'tasks' ? Truck : tab === 'discrepancies' ? CheckCircle2 : FileText}
                title={search ? 'Hech narsa topilmadi' : tab === 'tasks' ? 'Kutilayotgan yuk yo‘q' : tab === 'discrepancies' ? 'Hal qilinmagan farq yo‘q' : 'Nakladnoylar hali yo‘q'}
              >
                {!search && tab === 'tasks' ? "Ta'minot «Yangi xarid buyurtmasi» orqali kiritgan yuklar shu yerda paydo bo'ladi." : null}
              </EmptyState>
            )}
            <ScrollSentinel hasMore={scroll.hasMore} onMore={scroll.more} />
          </div>
        )}
      </div>

      {receiving && <ReceiveModal group={receiving} amounts={amounts} onClose={() => setReceiving(null)} onDone={done} />}
      {ordering && (
        <PurchaseOrderModal
          onClose={() => setOrdering(false)}
          onDone={() => {
            setOrdering(false)
            setTab('tasks')
            load()
          }}
        />
      )}
      {resolving && <ResolveModal r={resolving} onClose={() => setResolving(null)} onDone={done} />}
      {viewing && <NakladnoyView r={viewing} amounts={amounts} onClose={() => setViewing(null)} />}
    </div>
  )
}
