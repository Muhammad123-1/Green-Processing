'use client'

/**
 * Rejadan kelgan zayavkalar: ishlab chiqarish «Ta'minotga yuborish»ni bosganda yetmaydigan xomashyo shu yerga
 * tushadi (mahsulot, miqdor, qachongacha kerakligi tayyor). Ta'minot faqat ta'minotchi, narx va vaqtni kiritadi
 * -> oddiy buyurtma bo'ladi -> omborga qabul topshirig'i.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { CalendarClock, CheckCircle2, Loader2, PackagePlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { tashkentDate } from '@/lib/reportPeriod'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { localizeUnit } from '@/lib/units'

const dmy = (v: unknown) => String(v || '').slice(0, 10).split('-').reverse().join('.')
const input =
  'w-full rounded-lg border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500'

function shift(ymd: string, days: number) {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function DraftRow({ d, suppliers, canOrder, onDone }: { d: any; suppliers: any[]; canOrder: boolean; onDone: () => void }) {
  const { lang, formatUnit } = useLanguage()
  const q = (n: number | null | undefined, unit = 'kg') => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
  const today = tashkentDate()
  // the delivery should arrive the day before production needs it (not in the past)
  const defaultDate = (() => {
    const before = shift(d.needDate, -1)
    return before < today ? today : before
  })()
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(defaultDate)
  const [time, setTime] = useState('')
  const [qty, setQty] = useState(String(d.quantity))
  const [busy, setBusy] = useState(false)
  const detail = (d.detail || {}) as any

  const send = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true)
    try {
      const res = await fetch('/api/supply/plan-drafts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: d.id, ...body }) })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      toast.success(ok)
      if (body.action === 'order') window.dispatchEvent(new Event('gp:orders-changed'))
      onDone()
    } catch (e: any) {
      toast.error(e.message || 'Xato')
    } finally {
      setBusy(false)
    }
  }

  const late = d.needDate <= today
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-dark-750">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-base font-bold text-slate-900 dark:text-white">{getLocalizedName(d.productName, 'uz')}</div>
          <div className="text-xs text-slate-500">
            omborda {q(detail.stockKg)} · {detail.coverDays != null ? `${detail.coverDays} kunlik rejaga yetadi` : 'qoldiq noma\'lum'}
            {detail.incomingKg ? ` · yo'lda ${q(detail.incomingKg)}` : ''} · jami kerak {q(detail.needKg)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-bold text-blue-600">{q(d.quantity, d.unit)}</div>
          <div className={`flex items-center justify-end gap-1 text-xs font-semibold ${late ? 'text-red-600' : 'text-amber-600'}`}>
            <CalendarClock size={12} /> {dmy(d.needDate)} gacha kerak
          </div>
        </div>
      </div>
      {canOrder && (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs text-slate-500 lg:col-span-2">
              Ta'minotchi
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={input}>
                <option value="">— tanlang —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                <option value="other">Boshqa (qo'lda yozish)</option>
              </select>
              {supplierId === 'other' && <input placeholder="Ta'minotchi nomi" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className={`${input} mt-1`} />}
            </label>
            <label className="text-xs text-slate-500">
              Narx ({lang === 'ru' ? 'сум' : lang === 'en' ? 'UZS' : "so'm"} / {formatUnit(d.unit)})
              <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
            </label>
            <label className="text-xs text-slate-500">
              Kelish sanasi
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
            </label>
            <label className="text-xs text-slate-500">
              Vaqt
              <input placeholder="08:00 - 12:00" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
            </label>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label className="text-xs text-slate-500">
              Miqdor ({formatUnit(d.unit)})
              <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className={`${input} w-32`} />
            </label>
            <div className="flex gap-2">
              <button
                disabled={busy}
                onClick={() => {
                  const note = window.prompt('Bekor qilish sababi:')
                  if (note) send({ action: 'cancel', note }, 'Zayavka bekor qilindi')
                }}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-dark-700 dark:hover:bg-dark-800"
              >
                <X size={14} /> Bekor qilish
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  send(
                    {
                      action: 'order',
                      supplierId: supplierId && supplierId !== 'other' ? supplierId : undefined,
                      supplierName: supplierId === 'other' ? supplierName : undefined,
                      price,
                      expectedDate: date,
                      timeRange: time,
                      quantity: qty,
                    },
                    "Buyurtma berildi: omborga qabul topshirig'i tushdi"
                  )
                }
                className="flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Buyurtma berish
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default function PlanDraftOrders() {
  const { lang } = useLanguage()
  const q = (n: number | null | undefined, unit = 'kg') => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('uz-UZ')} ${localizeUnit(unit, lang)}`)
  const [data, setData] = useState<any>(null)
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/supply/plan-drafts', { cache: 'no-store' })
      if (res.ok) setData(await res.json())
    } catch {}
  }, [])
  useEffect(() => {
    load()
  }, [load])

  if (!data || (!data.open?.length && !data.recent?.length)) return null
  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 shadow-xs dark:border-blue-900/50 dark:bg-blue-950/20 sm:p-5">
      <div className="flex items-center gap-2">
        <PackagePlus size={18} className="text-blue-600" />
        <h2 className="font-bold text-slate-900 dark:text-white">Rejadan kelgan zayavkalar</h2>
        {data.open.length > 0 && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">{data.open.length}</span>}
      </div>
      {data.open.length === 0 ? (
        <p className="text-sm text-slate-500">Ochiq zayavka yo'q.</p>
      ) : (
        <div className="space-y-3">
          {data.open.map((d: any) => (
            <DraftRow key={`${d.id}-${d.updatedAt}`} d={d} suppliers={data.suppliers || []} canOrder={!!data.canOrder} onDone={load} />
          ))}
        </div>
      )}
      {data.recent.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-500">Oxirgi 7 kun: {data.recent.length} ta yopilgan zayavka</summary>
          <ul className="mt-2 space-y-1">
            {data.recent.map((d: any) => (
              <li key={d.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-white px-3 py-2 dark:bg-dark-900">
                <span className="font-medium">
                  {getLocalizedName(d.productName, 'uz')} — {q(d.quantity, d.unit)}
                </span>
                <span className="text-slate-500">
                  {d.status === 'ORDERED' && d.order
                    ? `Buyurtma #${d.order.id}: ${d.order.supplierName || '—'}, ${dmy(d.order.expectedDate)} ${d.order.timeRange || ''}`
                    : `Bekor qilingan: ${d.cancelNote || ''}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
