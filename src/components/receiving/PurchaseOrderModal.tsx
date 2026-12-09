'use client'

/**
 * Xarid buyurtmasi — Supply enters what was agreed with the supplier, laid out like the paper nakladnoy:
 * supplier, delivery day, lines of product / unit / quantity / price / sum, total.
 * The lines wait for the Zavsklad under «Qabul va nakladnoy»; nothing enters the stock until he confirms.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { getLocalizedName } from '@/lib/productTaxonomy'
import { toUzLatin } from '@/lib/cyrillicToUz'
import { localizeUnit } from '@/lib/units'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { lineSum, purchaseTotal } from '@/lib/purchaseOrder'
import { tashkentDate } from '@/lib/reportPeriod'

interface Line {
  key: number
  productId: string
  unit: string
  quantity: string
  price: string
}

const input =
  'w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500'
const num = (v: string) => {
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'))
  return v.trim() !== '' && Number.isFinite(n) ? n : null
}
const money = (n: number) => `${Math.round(n).toLocaleString('uz-UZ')} so‘m`

// delivery time is picked, not typed: half-hour steps through the working day
const TIME_SLOTS = Array.from({ length: (22 - 5) * 2 + 1 }, (_, i) => {
  const m = 5 * 60 + i * 30
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})

let nextKey = 1
const emptyLine = (): Line => ({ key: nextKey++, productId: '', unit: 'kg', quantity: '', price: '' })

export default function PurchaseOrderModal({
  supplier,
  onClose,
  onDone,
}: {
  /** fixed supplier (from the supplier's page); otherwise chosen here */
  supplier?: { id: number; name: string } | null
  onClose: () => void
  onDone: (purchaseNo: string) => void
}) {
  const { lang } = useLanguage()
  const [mounted, setMounted] = useState(false)
  const [products, setProducts] = useState<Array<{ id: number; name: string; unit?: string | null }>>([])
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string }>>([])
  const [supplierId, setSupplierId] = useState(supplier ? String(supplier.id) : '')
  const [expectedDate, setExpectedDate] = useState(tashkentDate())
  const [timeFrom, setTimeFrom] = useState('')
  const [timeTo, setTimeTo] = useState('')
  const timeRange = timeFrom ? (timeTo ? `${timeFrom} - ${timeTo}` : timeFrom) : ''
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([emptyLine()])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setMounted(true)
    fetch('/api/products', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setProducts((Array.isArray(j) ? j : j.products || []).filter((p: any) => p.isActive !== false)))
      .catch(() => toast.error("Mahsulotlar ro'yxatini yuklab bo'lmadi"))
    if (!supplier)
      fetch('/api/suppliers', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => setSuppliers((Array.isArray(j) ? j : []).filter((s: any) => s.isActive !== false)))
        .catch(() => toast.error("Ta'minotchilar ro'yxatini yuklab bo'lmadi"))
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [supplier, onClose])

  const sortedProducts = useMemo(
    () => [...products].map((p) => ({ ...p, label: getLocalizedName(p.name, lang) || p.name })).sort((a, b) => a.label.localeCompare(b.label)),
    [products, lang]
  )
  const sortedSuppliers = useMemo(() => [...suppliers].sort((a, b) => toUzLatin(a.name).localeCompare(toUzLatin(b.name))), [suppliers])

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const parsed = lines.map((l) => ({ quantity: num(l.quantity) ?? 0, price: num(l.price) }))
  const total = purchaseTotal(parsed)
  const ready = !!supplierId && lines.length > 0 && lines.every((l) => l.productId && (num(l.quantity) ?? 0) > 0 && num(l.price) != null)

  const submit = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/purchase-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: Number(supplierId),
          expectedDate,
          timeRange,
          note,
          lines: lines.map((l) => ({ productId: Number(l.productId), unit: l.unit, quantity: l.quantity, price: l.price })),
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      toast.success(`Xarid buyurtmasi ${j.purchaseNo} saqlandi — Zavsklad qabul topshiriqlarida ko'radi`)
      onDone(j.purchaseNo)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  if (!mounted) return null
  return createPortal(
    <div onClick={onClose} className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-dark-750 dark:bg-dark-900"
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-5 dark:border-dark-800">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Xarid buyurtmasi (nakladnoy)</h3>
            <p className="text-xs text-slate-500">
              Ta'minotchi bilan kelishilgan mahsulot, miqdor va narx. Zavsklad yuk kelganda tekshirib tasdiqlaydi — shundan keyingina omborga kirim bo'ladi.
            </p>
          </div>
          <button onClick={onClose} aria-label="close" className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-dark-800">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block sm:col-span-1">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">Kimdan (ta'minotchi) *</span>
              {supplier ? (
                <div className={`${input} bg-slate-50 font-semibold dark:bg-dark-850`}>{toUzLatin(supplier.name)}</div>
              ) : (
                <select className={input} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">— tanlang —</option>
                  {sortedSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {toUzLatin(s.name)}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">Kelish sanasi *</span>
              <input type="date" className={input} value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
            </label>
            <div className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">Vaqti (dan — gacha)</span>
              <div className="flex items-center gap-2">
                <select
                  className={input}
                  value={timeFrom}
                  onChange={(e) => {
                    const v = e.target.value
                    setTimeFrom(v)
                    if (!v || (timeTo && timeTo <= v)) setTimeTo('')
                  }}
                >
                  <option value="">—</option>
                  {TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <span className="text-slate-400">—</span>
                <select className={input} value={timeTo} disabled={!timeFrom} onChange={(e) => setTimeTo(e.target.value)}>
                  <option value="">—</option>
                  {TIME_SLOTS.filter((t) => t > timeFrom).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-750">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:bg-dark-850">
                <tr>
                  <th className="w-10 p-2.5 text-center">№</th>
                  <th className="p-2.5 text-left">Mahsulot</th>
                  <th className="w-24 p-2.5 text-left">Birlik</th>
                  <th className="w-32 p-2.5 text-right">Miqdor</th>
                  <th className="w-36 p-2.5 text-right">Narx (so'm)</th>
                  <th className="w-36 p-2.5 text-right">Summa</th>
                  <th className="w-10 p-2.5" />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const q = num(l.quantity)
                  const p = num(l.price)
                  return (
                    <tr key={l.key} className="border-t border-slate-100 dark:border-dark-800">
                      <td className="p-2 text-center text-slate-500">{i + 1}</td>
                      <td className="p-2">
                        <select
                          className={input}
                          value={l.productId}
                          onChange={(e) => {
                            const prod = products.find((x) => String(x.id) === e.target.value)
                            setLine(l.key, { productId: e.target.value, unit: prod?.unit || l.unit })
                          }}
                        >
                          <option value="">— mahsulot —</option>
                          {sortedProducts.map((p) => (
                            <option key={p.id} value={p.id} disabled={lines.some((o) => o.key !== l.key && o.productId === String(p.id))}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        <select className={input} value={l.unit} onChange={(e) => setLine(l.key, { unit: e.target.value })}>
                          {['kg', 'dona', 'litr', 'quti'].map((u) => (
                            <option key={u} value={u}>
                              {localizeUnit(u, lang)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        <input className={`${input} text-right font-mono`} inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                      </td>
                      <td className="p-2">
                        <input className={`${input} text-right font-mono`} inputMode="decimal" value={l.price} onChange={(e) => setLine(l.key, { price: e.target.value })} />
                      </td>
                      <td className="p-2 text-right font-mono font-semibold text-slate-900 dark:text-white">{q != null && p != null ? money(lineSum(q, p)) : '—'}</td>
                      <td className="p-2 text-center">
                        {lines.length > 1 && (
                          <button onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                            <Trash2 size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 dark:border-dark-750 dark:bg-dark-850">
                  <td colSpan={2} className="p-2.5">
                    <button onClick={() => setLines((ls) => [...ls, emptyLine()])} className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50 dark:text-blue-400">
                      <Plus size={14} /> Qator qo'shish
                    </button>
                  </td>
                  <td colSpan={3} className="p-2.5 text-right text-xs font-bold uppercase text-slate-500">
                    Jami
                  </td>
                  <td className="p-2.5 text-right font-mono font-black text-slate-900 dark:text-white">{money(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">Izoh (zavsklad va ta'minotchi ko'radi)</span>
            <textarea className={input} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>

          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold dark:bg-dark-800">
              Bekor qilish
            </button>
            <button disabled={!ready || saving} onClick={submit} className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
              {saving && <Loader2 size={16} className="animate-spin" />} Buyurtmani saqlash
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
