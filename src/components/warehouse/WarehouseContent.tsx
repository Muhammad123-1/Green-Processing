'use client'

/** What lies in the warehouse now: amount, minimum level, state — and a request to Supply for what is short. */
import React, { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Loader2, Package, Pencil, RefreshCw, Search, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, EmptyState, TD, TH, THEAD, TR, type Tone } from '@/components/common/PageKit'
import ChainModal from '@/components/chain/ChainModal'
import { INPUT, api, fmtQty } from '@/components/chain/chainClient'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { tashkentDate } from '@/lib/reportPeriod'

interface Material {
  key: string
  name: string
  nameUz: string
  unit: string
  currentStockKg: number
  minStock: number
  status: 'green' | 'yellow' | 'red'
  fifo?: { batches?: { id?: number }[] }
}
interface CatalogProduct {
  id: number
  name: string
  batches: { id: number }[]
}

const STATUS: Record<Material['status'], { tone: Tone; uz: string; ru: string; en: string }> = {
  green: { tone: 'emerald', uz: 'Yetarli', ru: 'В норме', en: 'Sufficient' },
  yellow: { tone: 'amber', uz: 'Kamaygan', ru: 'Мало', en: 'Low' },
  red: { tone: 'red', uz: 'Kritik', ru: 'Критично', en: 'Critical' },
}
const tomorrow = () => {
  const d = new Date(`${tashkentDate()}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

function Actions({ saving, onClose, label }: { saving: boolean; onClose: () => void; label: string }) {
  const { formatDual } = useLanguage()
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button type="button" onClick={onClose} className="rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:bg-dark-800 dark:text-slate-300">
        {formatDual('Bekor qilish', 'Отмена', 'Cancel')}
      </button>
      <button disabled={saving} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
        {saving && <Loader2 size={16} className="animate-spin" />} {label}
      </button>
    </div>
  )
}

function MinStockModal({ m, name, onClose, onDone }: { m: Material; name: string; onClose: () => void; onDone: () => void }) {
  const { formatDual, formatUnit } = useLanguage()
  const [value, setValue] = useState(m.minStock ? String(m.minStock) : '')
  const [saving, setSaving] = useState(false)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api('/api/warehouse/stock-level', { key: m.key, minStock: Number(value), productName: m.nameUz || m.name })
      onDone()
    } catch (err: any) {
      toast.error(err.message)
      setSaving(false)
    }
  }
  return (
    <ChainModal title={formatDual(`Minimal me'yor: ${name}`, `Минимальная норма: ${name}`, `Minimum level: ${name}`)} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          <span className="mb-1.5 block">
            {formatDual('Omborda kamida qancha tursin', 'Сколько должно быть на складе не меньше', 'Keep at least')} ({formatUnit(m.unit)})
          </span>
          <input className={INPUT} type="number" step="any" min="0" required autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <Actions saving={saving} onClose={onClose} label={formatDual('Saqlash', 'Сохранить', 'Save')} />
      </form>
    </ChainModal>
  )
}

function OrderModal({ m, name, catalog, onClose }: { m: Material; name: string; catalog: CatalogProduct[]; onClose: () => void }) {
  const { formatDual, formatUnit } = useLanguage()
  // enough to come back to twice the minimum; without a minimum the person types the amount
  const suggested = m.minStock > 0 ? Math.round(m.currentStockKg < m.minStock ? Math.max(m.minStock * 2 - m.currentStockKg, m.minStock) : m.minStock) : null
  const [f, setF] = useState({ qty: suggested ? String(suggested) : '', date: tomorrow(), timeRange: '09:00 - 12:00', note: '' })
  const [saving, setSaving] = useState(false)
  // the batches of the row belong to exactly one catalogue product
  const batchIds = new Set((m.fifo?.batches || []).map((b) => b.id).filter((id): id is number => typeof id === 'number'))
  const product = catalog.find((p) => p.batches.some((b) => batchIds.has(b.id))) ?? catalog.find((p) => p.name.toLowerCase().trim() === m.name.toLowerCase().trim())
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!product) return
    setSaving(true)
    try {
      await api('/api/orders', {
        productId: String(product.id),
        supplierId: null,
        supplierName: null,
        quantity: Number(f.qty),
        unit: m.unit,
        expectedDate: f.date,
        timeRange: f.timeRange,
        warehouseNotes: f.note.trim() || `Ombordagi qoldiq: ${fmtQty(m.currentStockKg)} ${m.unit}`,
        notes: null,
        status: 'PENDING',
      })
      toast.success(formatDual("Buyurtma Ta'minotga yuborildi", 'Заявка отправлена в снабжение', 'Request sent to Supply'))
      onClose()
    } catch (err: any) {
      toast.error(err.message)
      setSaving(false)
    }
  }
  return (
    <ChainModal title={formatDual(`Ta'minotga buyurtma: ${name}`, `Заявка в снабжение: ${name}`, `Request to Supply: ${name}`)} onClose={onClose}>
      {!product ? (
        <p className="text-sm text-slate-700 dark:text-slate-300">
          {formatDual('Bu mahsulot katalogda topilmadi. Uni «Buyurtmalar» sahifasidan buyurtma qiling.', 'Этот продукт не найден в каталоге. Закажите его на странице «Заказы».', 'This product is not in the catalogue. Order it on the Orders page.')}
        </p>
      ) : (
        <form onSubmit={save} className="space-y-4 text-sm font-medium text-slate-700 dark:text-slate-300">
          <p>
            {formatDual('Omborda', 'На складе', 'In stock')}:{' '}
            <b>
              {fmtQty(m.currentStockKg)} {formatUnit(m.unit)}
            </b>
          </p>
          <label className="block">
            <span className="mb-1.5 block">
              {formatDual('Qancha kerak', 'Сколько нужно', 'Amount needed')} ({formatUnit(m.unit)})
            </span>
            <input className={INPUT} type="number" step="any" min="0.001" required autoFocus value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block">{formatDual('Qachonga', 'К какой дате', 'Needed by')}</span>
              <input className={INPUT} type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1.5 block">{formatDual('Vaqti', 'Время', 'Time')}</span>
              <select className={INPUT} value={f.timeRange} onChange={(e) => setF({ ...f, timeRange: e.target.value })}>
                {['09:00 - 12:00', '12:00 - 15:00', '15:00 - 18:00'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
                <option value="Ixtiyoriy">{formatDual('Ixtiyoriy', 'Любое', 'Any time')}</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1.5 block">{formatDual('Izoh', 'Комментарий', 'Note')}</span>
            <input className={INPUT} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </label>
          <Actions saving={saving} onClose={onClose} label={formatDual('Yuborish', 'Отправить', 'Send')} />
        </form>
      )}
    </ChainModal>
  )
}

export default function WarehouseContent() {
  const { lang, formatDual, formatUnit } = useLanguage()
  const params = useSearchParams()
  const [materials, setMaterials] = useState<Material[] | null>(null)
  const [catalog, setCatalog] = useState<CatalogProduct[]>([])
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState(params.get('search') || '')
  const [open, setOpen] = useState<{ kind: 'min' | 'order'; m: Material } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setMaterials((await api<{ materials: Material[] }>('/api/warehouse/macro-stats')).materials || [])
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
    // needed only to send a request to Supply
    api<CatalogProduct[]>('/api/warehouse/inventory').then(
      (d) => setCatalog(Array.isArray(d) ? d : []),
      () => {}
    )
  }, [load])

  const nameOf = (m: Material) => (lang === 'ru' ? m.name : m.nameUz || m.name)
  const q = search.trim().toLowerCase()
  const shown = (materials || []).filter((m) => !q || `${m.name} ${m.nameUz}`.toLowerCase().includes(q))

  return (
    <div className="mx-auto max-w-7xl pb-12">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <div className="flex items-center gap-2 border-b border-slate-200 p-3 dark:border-dark-750">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={formatDual('Mahsulot nomi...', 'Название продукта...', 'Product name...')} className={`${INPUT} pl-9`} />
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label={formatDual('Yangilash', 'Обновить', 'Refresh')}
            className="rounded-lg border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-dark-700 dark:text-slate-300 dark:hover:bg-dark-800"
          >
            <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {!materials ? (
          failed ? (
            <EmptyState icon={Package} title={formatDual('Qoldiqlarni yuklab bo‘lmadi', 'Не удалось загрузить остатки', 'Could not load the stock')} />
          ) : (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" /> {formatDual('Yuklanmoqda...', 'Загрузка...', 'Loading...')}
            </div>
          )
        ) : !shown.length ? (
          <EmptyState icon={Package} title={formatDual('Mahsulot topilmadi', 'Ничего не найдено', 'Nothing found')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={THEAD}>
                <tr>
                  <th className={`${TH} text-left`}>{formatDual('Mahsulot', 'Продукт', 'Product')}</th>
                  <th className={`${TH} text-right`}>{formatDual('Qoldiq', 'Остаток', 'Stock')}</th>
                  <th className={`${TH} text-right`}>{formatDual("Minimal me'yor", 'Мин. норма', 'Minimum')}</th>
                  <th className={`${TH} text-center`}>{formatDual('Holati', 'Статус', 'Status')}</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => {
                  const st = STATUS[m.status]
                  return (
                    <tr key={m.key} className={TR}>
                      <td className={`${TD} font-medium text-slate-900 dark:text-white`}>{nameOf(m)}</td>
                      <td className={`${TD} whitespace-nowrap text-right font-semibold tabular-nums ${m.currentStockKg <= 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                        {fmtQty(Math.max(0, m.currentStockKg))} {formatUnit(m.unit)}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-right tabular-nums`}>
                        <button
                          type="button"
                          onClick={() => setOpen({ kind: 'min', m })}
                          title={formatDual("Me'yorni o'zgartirish", 'Изменить норму', 'Change the minimum')}
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-dark-800"
                        >
                          {m.minStock ? `${fmtQty(m.minStock)} ${formatUnit(m.unit)}` : formatDual('Belgilanmagan', 'Не задана', 'Not set')}
                          <Pencil size={13} className="text-slate-400" />
                        </button>
                      </td>
                      <td className={`${TD} text-center`}>
                        <Badge tone={st.tone}>{formatDual(st.uz, st.ru, st.en)}</Badge>
                      </td>
                      <td className={`${TD} text-right`}>
                        <button
                          type="button"
                          onClick={() => setOpen({ kind: 'order', m })}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-200 dark:hover:bg-dark-800"
                        >
                          <ShoppingCart size={14} /> {formatDual('Buyurtma', 'Заказать', 'Order')}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open?.kind === 'order' && <OrderModal m={open.m} name={nameOf(open.m)} catalog={catalog} onClose={() => setOpen(null)} />}
      {open?.kind === 'min' && (
        <MinStockModal
          m={open.m}
          name={nameOf(open.m)}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null)
            void load()
          }}
        />
      )}
    </div>
  )
}
