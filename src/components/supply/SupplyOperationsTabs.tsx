'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { ExternalLink, Link2, Plus, ShieldCheck } from 'lucide-react'
import PriceAnalyticsPanel from '@/components/director/executive/PriceAnalyticsPanel'
import { formatNumberSupply, getPoStatusLabel, tr } from '@/lib/supplyI18n'

export function SupplySuppliersTab({
  lang,
  suppliers,
  products,
  searchQuery,
  onRefreshAll,
  onToast,
}: {
  lang: string
  suppliers: any[]
  products: any[]
  searchQuery: string
  onRefreshAll: () => void
  onToast: (t: 'ok' | 'err', msg: string) => void
}) {
  const [selectedSup, setSelectedSup] = useState<any>(null)
  const [catForm, setCatForm] = useState({
    productId: '',
    quotePrice: '',
    approvedLeadTimeDays: '',
    contractNumber: '',
    contractValidTo: '',
    paymentTerms: '',
  })

  const filtered = suppliers.filter((s) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.trim().toLowerCase()
    return `${s.name} ${s.shortName || ''} ${s.phone || ''}`.toLowerCase().includes(q)
  })

  const saveCatalogEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedSup) return
    try {
      const res = await fetch('/api/supply/supplier-catalog', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: selectedSup.id,
          productId: Number(catForm.productId),
          quotePrice: catForm.quotePrice !== '' ? Number(catForm.quotePrice) : null,
          approvedLeadTimeDays: catForm.approvedLeadTimeDays !== '' ? Number(catForm.approvedLeadTimeDays) : null,
          contractNumber: catForm.contractNumber || null,
          contractValidTo: catForm.contractValidTo || null,
          paymentTerms: catForm.paymentTerms || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', tr(lang, 'Ta’minotchi katalogi yangilandi', 'Каталог поставщика обновлён', 'Supplier catalog updated'))
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-dark-800 border-b border-slate-200 dark:border-dark-700">
            <tr>
              <th className="p-3">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</th>
              <th className="p-3 text-right">{tr(lang, 'Hajm (kg)', 'Объём (кг)', 'Volume (kg)')}</th>
              <th className="p-3 text-right">{tr(lang, 'Xarid (UZS)', 'Сумма (UZS)', 'Spend (UZS)')}</th>
              <th className="p-3 text-right">{tr(lang, 'Vaznli o‘rt. narx', 'Средневзв. цена', 'Weighted Avg')}</th>
              <th className="p-3 text-right">{tr(lang, 'Brak %', 'Брак %', 'Defect %')}</th>
              <th className="p-3 text-right">OTD / OTIF</th>
              <th className="p-3 text-right">{tr(lang, 'Ulush %', 'Доля %', 'Conc. %')}</th>
              <th className="p-3">{tr(lang, 'Profil', 'Профиль', 'Profile')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
            {filtered.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-dark-800/50">
                <td className="p-3">
                  <div className="font-semibold text-slate-900 dark:text-white">{s.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {s.phone || '—'} • {s.receiptsCount} {tr(lang, 'qabul', 'приёмок', 'receipts')}
                  </div>
                </td>
                <td className="p-3 text-right font-mono">{formatNumberSupply(s.totalAcceptedKg, lang, 1)}</td>
                <td className="p-3 text-right font-mono">{formatNumberSupply(s.verifiedSpendUzs, lang, 0)}</td>
                <td className="p-3 text-right font-mono">
                  {s.weightedAvgPriceKg != null ? formatNumberSupply(s.weightedAvgPriceKg, lang, 0) : '—'}
                </td>
                <td className="p-3 text-right font-mono">
                  {s.incomingDefectRate != null ? `${s.incomingDefectRate}%` : '—'}
                </td>
                <td className="p-3 text-right font-mono">
                  {s.otdRatePercent != null ? `${s.otdRatePercent}%` : '—'} / {s.otifRatePercent != null ? `${s.otifRatePercent}%` : '—'}
                </td>
                <td className="p-3 text-right font-mono">
                  {s.concentrationPercent != null ? `${s.concentrationPercent}%` : '—'}
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedSup(s)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-dark-700 text-[11px] font-medium"
                    >
                      {tr(lang, 'Batafsil / Katalog', 'Каталог и детали', 'Detail & Catalog')}
                    </button>
                    <Link href={`/suppliers/${s.id}`} className="text-indigo-500 hover:underline">
                      <ExternalLink size={13} />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedSup && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white dark:bg-dark-850 w-full max-w-lg h-full overflow-y-auto p-6 space-y-5 border-l border-slate-200 dark:border-dark-700">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{selectedSup.name}</h3>
              <button type="button" onClick={() => setSelectedSup(null)} className="text-xs px-2.5 py-1 rounded border">
                {tr(lang, 'Yopish', 'Закрыть', 'Close')}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-dark-800 p-3 rounded-xl">
              <div>{tr(lang, 'Qabul braki:', 'Брак приёмки:', 'Defect Rate:')} <b>{selectedSup.incomingDefectRate != null ? `${selectedSup.incomingDefectRate}%` : '—'}</b></div>
              <div>{tr(lang, 'Tekshirilgan:', 'Проверено:', 'Inspected:')} <b>{formatNumberSupply(selectedSup.inspectedQty, lang)}</b></div>
              <div>{tr(lang, 'Narx qamrovi:', 'Покрытие цен:', 'Price Cov.:')} <b>{selectedSup.priceCoveragePercent != null ? `${selectedSup.priceCoveragePercent}%` : '—'}</b></div>
              <div>{tr(lang, 'O‘rt. Lead Time:', 'Ср. Lead Time:', 'Avg Lead Time:')} <b>{selectedSup.avgLeadTimeDays != null ? `${selectedSup.avgLeadTimeDays}d` : '—'}</b></div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold">{tr(lang, 'Mahsulot katalogi va taklif narxi qo‘shish', 'Каталог и котировки', 'Add Product Quote & Contract')}</h4>
              <form onSubmit={saveCatalogEntry} className="space-y-2 text-xs">
                <select
                  required
                  value={catForm.productId}
                  onChange={(e) => setCatForm((p) => ({ ...p, productId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-2.5 py-1.5"
                >
                  <option value="">{tr(lang, 'Mahsulotni tanlang', 'Выберите продукт', 'Select product')}</option>
                  {products.filter((p) => p.type !== 'FINISHED_GOOD').map((p) => (
                    <option key={p.id} value={p.id}>{p.nameUz || p.name} ({p.unit})</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.01" placeholder="Quote UZS" value={catForm.quotePrice} onChange={(e) => setCatForm((p) => ({ ...p, quotePrice: e.target.value }))} className="rounded-lg border px-2.5 py-1.5 dark:bg-dark-900" />
                  <input type="number" placeholder="Lead Time (days)" value={catForm.approvedLeadTimeDays} onChange={(e) => setCatForm((p) => ({ ...p, approvedLeadTimeDays: e.target.value }))} className="rounded-lg border px-2.5 py-1.5 dark:bg-dark-900" />
                  <input type="text" placeholder="Contract #" value={catForm.contractNumber} onChange={(e) => setCatForm((p) => ({ ...p, contractNumber: e.target.value }))} className="rounded-lg border px-2.5 py-1.5 dark:bg-dark-900" />
                  <input type="date" value={catForm.contractValidTo} onChange={(e) => setCatForm((p) => ({ ...p, contractValidTo: e.target.value }))} className="rounded-lg border px-2.5 py-1.5 dark:bg-dark-900" />
                </div>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium">
                  {tr(lang, 'Saqlash (tarix saqlanadi)', 'Сохранить котировку', 'Save Quote & Contract')}
                </button>
              </form>
            </div>

            {selectedSup.catalogEntries?.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="font-semibold">{tr(lang, 'Saqlangan assortiment', 'Ассортимент поставщика', 'Saved Catalog')}</div>
                {selectedSup.catalogEntries.map((c: any) => (
                  <div key={c.key} className="p-2 rounded-lg border border-slate-200 dark:border-dark-700">
                    <div>Product #{c.productId} • Quote: <b>{c.quotePrice != null ? `${formatNumberSupply(c.quotePrice, lang)} ${c.currency}` : '—'}</b></div>
                    <div className="text-[11px] text-slate-400">Contract: {c.contractNumber || '—'} • Valid to: {c.contractValidTo || '—'}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function SupplyDeliveriesTab({
  lang,
  deliveriesData,
  onRefreshAll,
  onToast,
}: {
  lang: string
  deliveriesData: any
  onRefreshAll: () => void
  onToast: (t: 'ok' | 'err', msg: string) => void
}) {
  const [linkRow, setLinkRow] = useState<any>(null)
  const [linkSubmitting, setLinkSubmitting] = useState(false)
  // One idempotency key per opened form: a double click / retry cannot create a second receipt or ShopArrival
  const [linkIdempotencyKey, setLinkIdempotencyKey] = useState('')
  const emptyLinkForm = () => ({
    sourceTable: 'INCOMING_ACT' as 'INCOMING_ACT' | 'SHOP_ARRIVAL' | 'PO_RECEIPT',
    sourceId: '',
    actNumber: '',
    batchNumber: '',
    deliveredQuantity: '',
    acceptedQuantity: '',
    rejectedQuantity: '0',
    actualUnitPrice: '',
    receiptDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date()),
  })
  const [linkForm, setLinkForm] = useState(emptyLinkForm)

  const rows: any[] = deliveriesData?.rows || []
  const acts: any[] = deliveriesData?.candidateActs || []
  const arrivals: any[] = deliveriesData?.candidateArrivals || []

  const submitReceiptLink = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!linkRow || linkSubmitting) return
    if (linkForm.sourceTable !== 'PO_RECEIPT' && !linkForm.sourceId) {
      onToast('err', tr(lang, 'Manba hujjatni tanlang', 'Выберите исходный документ', 'Choose the source document'))
      return
    }
    setLinkSubmitting(true)
    try {
      const res = await fetch('/api/supply/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchaseOrderId: linkRow.poId,
          purchaseOrderItemId: linkRow.poLineId,
          ...linkForm,
          sourceId: linkForm.sourceId ? Number(linkForm.sourceId) : null,
          // Only a brand-new PO receipt may create a ShopArrival; linking an existing act/arrival must not
          // register the same goods in stock a second time.
          createShopArrivalIfMissing: linkForm.sourceTable === 'PO_RECEIPT',
          idempotencyKey: linkIdempotencyKey,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast(
        'ok',
        json.duplicate
          ? tr(lang, 'Bu hujjat allaqachon bog‘langan (idempotent)', 'Документ уже привязан', 'Already linked (idempotent)')
          : tr(lang, 'Qabul muvaffaqiyatli bog‘landi', 'Приёмка привязана к PO', 'Receipt linked cleanly')
      )
      setLinkRow(null)
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    } finally {
      setLinkSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-dark-800 border-b border-slate-200 dark:border-dark-700">
            <tr>
              <th className="p-3">PO №</th>
              <th className="p-3">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</th>
              <th className="p-3">{tr(lang, 'Mahsulot', 'Продукт', 'Product')}</th>
              <th className="p-3">{tr(lang, 'Kelishilgan / Kelgan', 'План / Факт дата', 'Expected / Arrived')}</th>
              <th className="p-3 text-right">{tr(lang, 'Buyurtma', 'Заказ', 'Ordered')}</th>
              <th className="p-3 text-right">{tr(lang, 'Qabul / Rad', 'Прин / Откл', 'Acc / Rej')}</th>
              <th className="p-3 text-right">{tr(lang, 'Qolgan', 'Остаток', 'Open')}</th>
              <th className="p-3">{tr(lang, 'Holat / Akt', 'Статус / Акт', 'Status / Acts')}</th>
              <th className="p-3">{tr(lang, 'Amal', 'Действие', 'Action')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-500">
                  {tr(lang, 'Yetkazib berish kuzatuvi uchun PO buyurtma yarating', 'Создайте заказ PO для отслеживания доставок', 'Create POs to track deliveries & incoming QC')}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={`${r.poId}-${r.poLineId}`}>
                  <td className="p-3 font-mono font-semibold">{r.poNumber}</td>
                  <td className="p-3">{r.supplierName}</td>
                  <td className="p-3">{lang === 'ru' ? r.nameRu : lang === 'en' ? r.nameEn : r.nameUz} ({r.unit})</td>
                  <td className="p-3 font-mono">{r.expectedDate || '—'} / {r.actualArrivalDate || '—'}</td>
                  <td className="p-3 text-right font-mono">{r.orderedQuantity}</td>
                  <td className="p-3 text-right font-mono">
                    <span className="text-emerald-600">{r.acceptedQuantity}</span> /{' '}
                    <span className="text-rose-500">{r.rejectedQuantity}</span>
                  </td>
                  <td className="p-3 text-right font-mono font-bold">{r.openQuantity}</td>
                  <td className="p-3">
                    <div>{getPoStatusLabel(r.status, lang, r.isOverdue)}</div>
                    {r.receiptLinks.map((rl: any) => (
                      <div key={rl.linkId} className="text-[10px] text-slate-400">
                        {rl.actNumber || `${rl.sourceTable}#${rl.sourceId}`}
                      </div>
                    ))}
                  </td>
                  <td className="p-3">
                    {r.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setLinkRow(r)
                          setLinkIdempotencyKey(`UI-REC:${r.poLineId}:${Date.now()}:${Math.random().toString(36).slice(2)}`)
                          // Full reset: source/act/batch/price from a previously opened row must not leak into this one
                          setLinkForm({
                            ...emptyLinkForm(),
                            deliveredQuantity: String(r.openQuantity || ''),
                            acceptedQuantity: String(r.openQuantity || ''),
                          })
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] flex items-center gap-1"
                      >
                        <Link2 size={12} />
                        {tr(lang, 'Qabul bog‘lash', 'Привязать приёмку', 'Link Receipt')}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {linkRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={submitReceiptLink} className="bg-white dark:bg-dark-850 rounded-2xl p-5 max-w-md w-full space-y-3 border border-slate-200 dark:border-dark-700 text-xs">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              {linkRow.poNumber} • {linkRow.nameUz}
            </h3>
            <div>
              <label className="block text-slate-500 mb-1">{tr(lang, 'Manba turi', 'Тип источника', 'Source')}</label>
              <select
                value={linkForm.sourceTable}
                onChange={(e) =>
                  setLinkForm((p) => ({
                    ...p,
                    sourceTable: e.target.value as any,
                    sourceId: '',
                    actNumber: '',
                    batchNumber: '',
                    actualUnitPrice: '',
                  }))
                }
                className="w-full rounded-lg border px-2.5 py-1.5 dark:bg-dark-900"
              >
                <option value="INCOMING_ACT">{tr(lang, 'Mavjud Kiruvchi Aktga bog‘lash', 'Существующий Акт приёмки', 'Link existing Incoming Act')}</option>
                <option value="SHOP_ARRIVAL">{tr(lang, 'Mavjud ShopArrivalga bog‘lash', 'Существующий ShopArrival', 'Link existing ShopArrival')}</option>
                <option value="PO_RECEIPT">{tr(lang, 'Yangi qabul (faqat accepted omborga tushadi)', 'Новая приёмка (в склад только accepted)', 'New PO Receipt (accepted stock only)')}</option>
              </select>
            </div>
            {linkForm.sourceTable === 'INCOMING_ACT' && (
              <select
                required
                value={linkForm.sourceId}
                onChange={(e) => {
                  const act = acts.find((a) => String(a.id) === e.target.value)
                  setLinkForm((p) => ({
                    ...p,
                    sourceId: e.target.value,
                    actNumber: act?.actNumber || '',
                    batchNumber: act?.batchNumber || '',
                    // The act's warehouseKg is the quantity actually received; the API returns no accepted/rejected split
                    deliveredQuantity: act?.warehouseKg != null ? String(act.warehouseKg) : p.deliveredQuantity,
                    acceptedQuantity: act?.warehouseKg != null ? String(act.warehouseKg) : p.acceptedQuantity,
                    rejectedQuantity: act ? '0' : p.rejectedQuantity,
                    actualUnitPrice: act?.pricePerKg != null ? String(act.pricePerKg) : p.actualUnitPrice,
                    receiptDate: act?.actDate || p.receiptDate,
                  }))
                }}
                className="w-full rounded-lg border px-2.5 py-1.5 dark:bg-dark-900"
              >
                <option value="">— {tr(lang, 'Aktni tanlang', 'Выберите акт', 'Choose act')} —</option>
                {acts.slice(0, 60).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.actDate} | {a.actNumber} | {a.productName} | {a.warehouseKg} kg
                  </option>
                ))}
              </select>
            )}
            {linkForm.sourceTable === 'SHOP_ARRIVAL' && (
              <select
                required
                value={linkForm.sourceId}
                onChange={(e) => {
                  const arr = arrivals.find((a) => String(a.id) === e.target.value)
                  setLinkForm((p) => ({
                    ...p,
                    sourceId: e.target.value,
                    batchNumber: arr?.batch || '',
                    deliveredQuantity: arr ? String(arr.quantity) : p.deliveredQuantity,
                    acceptedQuantity: arr ? String(arr.quantity) : p.acceptedQuantity,
                    receiptDate: arr?.date || p.receiptDate,
                  }))
                }}
                className="w-full rounded-lg border px-2.5 py-1.5 dark:bg-dark-900"
              >
                <option value="">— {tr(lang, 'Kirimni tanlang', 'Выберите приход', 'Choose ShopArrival')} —</option>
                {arrivals.slice(0, 60).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.date} | {a.nomenclature} | {a.quantity} | {a.batch || ''}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Kelgan', 'Доставлено', 'Delivered')}</label>
                <input type="number" step="0.01" required value={linkForm.deliveredQuantity} onChange={(e) => setLinkForm((p) => ({ ...p, deliveredQuantity: e.target.value }))} className="w-full rounded-lg border px-2 py-1.5 dark:bg-dark-900" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Qabul', 'Принято', 'Accepted')}</label>
                <input type="number" step="0.01" required value={linkForm.acceptedQuantity} onChange={(e) => setLinkForm((p) => ({ ...p, acceptedQuantity: e.target.value }))} className="w-full rounded-lg border px-2 py-1.5 dark:bg-dark-900" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'Rad', 'Отклонено', 'Rejected')}</label>
                <input type="number" step="0.01" value={linkForm.rejectedQuantity} onChange={(e) => setLinkForm((p) => ({ ...p, rejectedQuantity: e.target.value }))} className="w-full rounded-lg border px-2 py-1.5 dark:bg-dark-900" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="Batch #" value={linkForm.batchNumber} onChange={(e) => setLinkForm((p) => ({ ...p, batchNumber: e.target.value }))} className="rounded-lg border px-2.5 py-1.5 dark:bg-dark-900" />
              <input type="date" value={linkForm.receiptDate} onChange={(e) => setLinkForm((p) => ({ ...p, receiptDate: e.target.value }))} className="rounded-lg border px-2.5 py-1.5 dark:bg-dark-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLinkRow(null)} className="px-3 py-1.5 rounded-lg border">
                {tr(lang, 'Bekor', 'Отмена', 'Cancel')}
              </button>
              <button type="submit" disabled={linkSubmitting} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-medium disabled:opacity-50">
                {tr(lang, 'Saqlash', 'Сохранить', 'Link Receipt')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export function SupplyAnalyticsTab({
  lang,
  analytics,
  products,
  selectedCanonicalId,
  onSelectCanonicalId,
  onOpenDrillDown,
}: {
  lang: string
  analytics: any
  products: any[]
  selectedCanonicalId: string
  onSelectCanonicalId: (cid: string) => void
  onOpenDrillDown: (cid: string) => void
}) {
  const abc = analytics?.abcAnalysis || { rows: [], thresholdPolicyStatus: 'WAITING_FOR_BUSINESS_CONFIRMATION' }
  const comparison = analytics?.supplierComparison || []

  return (
    <div className="space-y-6">
      {/* Shared Price Analytics Engine (1-5 intra-month weeks, 12 months, 36 multi-year months) */}
      <PriceAnalyticsPanel lang={lang} />

      {/* Supplier Comparison */}
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {tr(lang, 'Ta’minotchilarni taqqoslash (bir xil mahsulot / UZS)', 'Сравнение поставщиков (по продукту / UZS)', 'Supplier Comparison (Same Product / UZS)')}
          </h3>
          <select
            value={selectedCanonicalId}
            onChange={(e) => onSelectCanonicalId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-dark-600 bg-white dark:bg-dark-900 px-3 py-1.5 text-xs"
          >
            {(abc.rows || []).map((r: any) => (
              <option key={r.canonicalId} value={r.canonicalId}>
                {lang === 'ru' ? r.nameRu : lang === 'en' ? r.nameEn : r.nameUz}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-dark-800 border-b">
              <tr>
                <th className="p-2.5">{tr(lang, 'Ta’minotchi', 'Поставщик', 'Supplier')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Qabul hajmi', 'Объём', 'Accepted Qty')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Vaznli narx (UZS)', 'Ср. цена (UZS)', 'Weighted Price')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Narx qamrovi', 'Покрытие цен', 'Coverage')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Brak %', 'Брак %', 'Defect %')}</th>
                <th className="p-2.5 text-right">Lead Time / OTIF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
              {comparison.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500">
                    {tr(lang, 'Mahsulot bo‘yicha yetkazib berish ma’lumoti topilmadi', 'Нет данных по поставкам этого продукта', 'No supplier receipts for selected product')}
                  </td>
                </tr>
              ) : (
                comparison.map((c: any) => (
                  <tr key={c.supplierName}>
                    <td className="p-2.5 font-medium">{c.supplierName}</td>
                    <td className="p-2.5 text-right font-mono">{formatNumberSupply(c.acceptedQty, lang)} {c.unit}</td>
                    <td className="p-2.5 text-right font-mono font-bold">{formatNumberSupply(c.weightedAvgPrice, lang, 0)}</td>
                    <td className="p-2.5 text-right font-mono">{c.priceCoveragePercent != null ? `${c.priceCoveragePercent}%` : '—'}</td>
                    <td className="p-2.5 text-right font-mono">{c.incomingDefectRate != null ? `${c.incomingDefectRate}%` : '—'}</td>
                    <td className="p-2.5 text-right font-mono">
                      {c.avgLeadTimeDays != null ? `${c.avgLeadTimeDays}d` : '—'} / {c.otifRatePercent != null ? `${c.otifRatePercent}%` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ABC Spend Analysis */}
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {tr(lang, 'ABC Xarid Tahlili (Real tasdiqlangan qiymat bo‘yicha)', 'ABC-анализ закупок (По подтверждённой стоимости)', 'ABC Spend Analysis (Verified Value)')}
          </h3>
          {abc.thresholdPolicyStatus === 'WAITING_FOR_BUSINESS_CONFIRMATION' && (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              {tr(lang, 'A/B/C chegaralar (80/95%) biznes tasdig‘ini kutmoqda', 'Пороги A/B/C (80/95%) ждут утверждения бизнеса', 'A/B/C thresholds (80/95%) awaiting policy confirmation')}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-dark-800 border-b">
              <tr>
                <th className="p-2.5">#</th>
                <th className="p-2.5">{tr(lang, 'Mahsulot', 'Продукт', 'Product')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Hajm', 'Объём', 'Qty')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Qiymat (UZS)', 'Сумма (UZS)', 'Verified Spend')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Ulush %', 'Доля %', 'Share %')}</th>
                <th className="p-2.5 text-right">{tr(lang, 'Kumulyativ %', 'Накопительно %', 'Cum %')}</th>
                <th className="p-2.5">ABC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
              {(abc.rows || []).map((r: any) => (
                <tr key={`${r.canonicalId}-${r.unit}`} className="hover:bg-slate-50 dark:hover:bg-dark-800 cursor-pointer" onClick={() => onOpenDrillDown(r.canonicalId)}>
                  <td className="p-2.5 font-mono">{r.rank}</td>
                  <td className="p-2.5 font-medium">{lang === 'ru' ? r.nameRu : lang === 'en' ? r.nameEn : r.nameUz}</td>
                  <td className="p-2.5 text-right font-mono">{formatNumberSupply(r.acceptedQty, lang)} {r.unit}</td>
                  <td className="p-2.5 text-right font-mono font-bold">{formatNumberSupply(r.verifiedValue, lang, 0)}</td>
                  <td className="p-2.5 text-right font-mono">{r.sharePercent}%</td>
                  <td className="p-2.5 text-right font-mono">{r.cumulativePercent}%</td>
                  <td className="p-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      r.abcClass === 'A' ? 'bg-indigo-100 text-indigo-700' : r.abcClass === 'B' ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-600'
                    }`}>{r.abcClass}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export function SupplyFinanceTab({
  lang,
  finance,
  onRefreshAll,
  onToast,
}: {
  lang: string
  finance: any
  onRefreshAll: () => void
  onToast: (t: 'ok' | 'err', msg: string) => void
}) {
  const [periodKey, setPeriodKey] = useState(new Date().toISOString().slice(0, 7))
  const [amount, setAmount] = useState('')

  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await fetch('/api/supply/finance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodKey, currency: 'UZS', scope: 'ALL', approvedAmount: Number(amount) }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      onToast('ok', tr(lang, 'Budjet saqlandi', 'Бюджет сохранён', 'Budget saved'))
      setAmount('')
      onRefreshAll()
    } catch (err: any) {
      onToast('err', err.message)
    }
  }

  return (
    <div className="space-y-6">
      {/* Strictly separated financial buckets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs text-slate-500">{tr(lang, 'Ochiq PO majburiyati', 'Обязательства по открытым PO', 'Open PO Commitments')}</div>
          <div className="mt-1 text-lg font-bold font-mono">
            {Object.keys(finance?.openPoCommitmentsByCurrency || {}).length === 0
              ? '0 UZS'
              : Object.entries(finance.openPoCommitmentsByCurrency).map(([c, v]: [string, any]) => `${formatNumberSupply(v, lang, 0)} ${c}`).join(' • ')}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs text-slate-500">{tr(lang, 'Qabul qiymati (Akt bo‘yicha)', 'Стоимость приёмок (По актам)', 'Verified Receipt Value')}</div>
          <div className="mt-1 text-lg font-bold font-mono">{formatNumberSupply(finance?.verifiedReceiptValueUzs, lang, 0)} UZS</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs text-slate-500">{tr(lang, 'Xarid hisob-fakturalari (Invoice)', 'Счета-фактуры (Invoice)', 'Purchase Invoices')}</div>
          <div className="mt-1 text-lg font-bold font-mono">{formatNumberSupply(finance?.invoicedTotalUzs, lang, 0)} UZS</div>
          <div className="text-[11px] text-emerald-600">{tr(lang, 'To‘langani:', 'Оплачено:', 'Paid:')} {formatNumberSupply(finance?.invoicePaidTotalUzs, lang, 0)} UZS</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-4">
          <div className="text-xs text-slate-500">{tr(lang, 'To‘langan pul oqimi (Transaction)', 'Фактические оплаты (Расходы)', 'Paid Cash Outflow')}</div>
          <div className="mt-1 text-lg font-bold font-mono">{formatNumberSupply(finance?.cashExpenseTransactionsTotalUzs, lang, 0)} UZS</div>
          <Link href="/supplier-debts" className="text-[11px] text-indigo-500 hover:underline flex items-center gap-1 mt-1">
            {tr(lang, 'Ta’minotchi qarzdorligini ochish', 'Открыть долги поставщикам', 'Open Supplier Debts')} <ExternalLink size={11} />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-3">
          <h3 className="font-semibold text-sm">{tr(lang, 'Tasdiqlangan xarid budjeti', 'Утверждённый бюджет закупок', 'Approved Purchase Budget')}</h3>
          <form onSubmit={saveBudget} className="flex flex-wrap gap-2 text-xs">
            <input type="text" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} placeholder="YYYY-MM" className="rounded-lg border px-2.5 py-1.5 w-28 dark:bg-dark-900" required />
            <input type="number" step="1000" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="UZS" className="rounded-lg border px-2.5 py-1.5 flex-1 dark:bg-dark-900" required />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium">
              {tr(lang, 'Budjet saqlash', 'Сохранить', 'Save Budget')}
            </button>
          </form>
          <div className="space-y-1.5 text-xs">
            {(finance?.budgets || []).length === 0 ? (
              <div className="text-slate-500">{tr(lang, 'Budjet kiritilmagan (farq noma’lum)', 'Бюджет не задан (отклонение неизвестно)', 'No budget configured (variance unknown)')}</div>
            ) : (
              finance.budgets.map((b: any) => (
                <div key={b.key} className="flex justify-between p-2 rounded-lg bg-slate-50 dark:bg-dark-800">
                  <span className="font-mono">{b.periodKey} ({b.currency})</span>
                  <span className="font-mono font-bold">{formatNumberSupply(b.approvedAmount, lang, 0)} {b.currency}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-3">
          <h3 className="font-semibold text-sm">{tr(lang, 'Mavjud Xarid Hisob-Fakturalari (PURCHASE_INVOICE)', 'Существующие счета-фактуры закупок', 'Purchase Invoices Evidence')}</h3>
          <div className="max-h-60 overflow-y-auto space-y-1.5 text-xs">
            {(finance?.invoices || []).length === 0 ? (
              <div className="text-slate-500">{tr(lang, 'Tanlangan davrda hisob-fakturalar topilmadi', 'Счета-фактуры не найдены', 'No purchase invoices in period')}</div>
            ) : (
              finance.invoices.map((inv: any) => (
                <div key={inv.id} className="flex justify-between p-2 rounded-lg border border-slate-100 dark:border-dark-700">
                  <div>
                    <div className="font-mono font-semibold">{inv.invoiceNumber}</div>
                    <div className="text-[11px] text-slate-400">{inv.status}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div>{formatNumberSupply(inv.totalAmount, lang, 0)}</div>
                    <div className="text-[11px] text-emerald-600">{tr(lang, 'To‘langan:', 'Опл.:', 'Paid:')} {formatNumberSupply(inv.paidAmount, lang, 0)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
