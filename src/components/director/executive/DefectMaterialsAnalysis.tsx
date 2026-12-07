'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  FileText,
  Layers,
  Loader2,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  DefectLevel1Product,
  DefectLevel2Batch,
  DefectLevel3Act,
} from '@/lib/defectAnalyticsService'
import { matchesMultilingualSearch } from '@/lib/productI18n'
import { ScrollSentinel, useVisibleCount } from '@/components/common/InfiniteScroll'
import { toUzLatin } from '@/lib/cyrillicToUz'
import { localizeUnit } from '@/lib/units'
import { localizeDefectReason } from '@/lib/directorLocalization'

export interface DefectItem {
  id: string
  type: string
  defectNumber?: string
  productName: string
  batchNumber?: string
  quantityKg: number
  unit?: string
  defectType?: string
  reason?: string
  actionTaken?: string
  date: string
  responsible?: string
  status?: string
  cost?: number
}

interface Props {
  items?: DefectItem[]
  dateFrom?: string
  dateTo?: string
  lang?: string
}

export default function DefectMaterialsAnalysis({ dateFrom = '', dateTo = '', lang = 'uz' }: Props) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)

  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [unitFilter, setUnitFilter] = useState<'ALL' | 'kg' | 'dona'>('ALL')

  // 3-Level Drill-Down States: Level 1 (Products) -> Level 2 (Batches) -> Level 3 (Acts)
  const [selectedProduct, setSelectedProduct] = useState<DefectLevel1Product | null>(null)
  const [selectedBatch, setSelectedBatch] = useState<DefectLevel2Batch | null>(null)
  const [selectedAct, setSelectedAct] = useState<DefectLevel3Act | null>(null)

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams()
      if (dateFrom) p.set('from', dateFrom)
      if (dateTo) p.set('to', dateTo)
      if (!dateFrom && !dateTo) p.set('period', 'all')

      const res = await fetch(`/api/director/defect-analytics?${p.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (res.ok && json.success) {
        setData(json)
        setSelectedProduct(null)
        setSelectedBatch(null)
      }
    } catch (e) {
      console.error('Failed to load defect analytics:', e)
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  const products: DefectLevel1Product[] = data?.products || []
  const kpis = data?.kpis

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (unitFilter !== 'ALL' && p.unit !== unitFilter) return false
      if (search.trim()) {
        return matchesMultilingualSearch(
          { id: p.productId, name: p.rawName, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, canonicalId: p.canonicalId },
          search
        )
      }
      return true
    })
  }, [products, unitFilter, search])
  // 25 rows at a time; the next 25 load when the end of the list is reached
  const prodScroll = useVisibleCount(`${unitFilter}|${search}`, filteredProducts.length)
  const batchScroll = useVisibleCount(selectedProduct?.canonicalId, selectedProduct?.batches.length ?? 0)
  const actScroll = useVisibleCount(selectedBatch?.batchKey, selectedBatch?.acts.length ?? 0)

  const productChartData = useMemo(() => {
    return filteredProducts
      .filter((p) => p.unit === 'kg' && (p.productionDefectRate !== null || p.incomingDefectRate !== null || p.techWasteRate !== null))
      .slice(0, 10)
      .map((p) => ({
        name: lang === 'ru' ? p.nameRu : lang === 'en' ? p.nameEn : p.nameUz,
        incomingRate: p.incomingDefectRate ?? 0,
        productionRate: p.productionDefectRate ?? 0,
        techWasteRate: p.techWasteRate ?? 0,
        canonicalId: p.canonicalId,
      }))
  }, [filteredProducts, lang])

  const topBatchesData = useMemo(() => {
    const list: Array<{ label: string; rate: number; qty: number; base: number; unit: string; product: DefectLevel1Product; batch: DefectLevel2Batch }> = []
    for (const p of filteredProducts) {
      for (const b of p.batches) {
        if (b.defectRatePercent !== null && b.batchTotalQty && b.batchTotalQty > 0) {
          const bTag = b.hasBatchNumber && b.batchNumber ? `#${b.batchNumber}` : (b.actNumbers[0] || b.receiptDate || '—')
          list.push({
            label: `${lang === 'ru' ? p.nameRu : lang === 'en' ? p.nameEn : p.nameUz} · ${bTag}`,
            rate: b.defectRatePercent,
            qty: b.totalDefectQty,
            base: b.batchTotalQty,
            unit: b.unit,
            product: p,
            batch: b,
          })
        }
      }
    }
    return list.sort((a, b) => b.rate - a.rate).slice(0, 8)
  }, [filteredProducts, lang])

  // the service's placeholder for a missing reason is Uzbek: show it in the chosen language
  const reasonText = (r: string | null | undefined) => localizeDefectReason(r, lang)
  const getProductLabel = (p: DefectLevel1Product) => (lang === 'ru' ? p.nameRu : lang === 'en' ? p.nameEn : p.nameUz)

  const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${v.toFixed(2)}%`)
  const fmtQty = (v: number | null | undefined, unit = 'kg') => (v == null ? '—' : `${v.toLocaleString('uz-UZ', { maximumFractionDigits: 2 })} ${localizeUnit(unit, lang)}`)

  return (
    <div className="space-y-4">
      {loading && !data ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <Loader2 size={28} className="animate-spin mx-auto mb-2 text-rose-500" />
          {t('Brak va chiqindilar zanjiri hisoblanmoqda...', 'Загрузка аналитики брака...', 'Loading defect analytics...')}
        </div>
      ) : data?.isFuture ? (
        <div className="p-8 text-center rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 text-xs font-bold text-amber-800">
          {t('Kelajakdagi davr tanlandi — brak dalolatnomalari mavjud emas.', 'Выбран будущий период — акты брака отсутствуют.', 'Future period selected — no defect records exist.')}
        </div>
      ) : (
        <>
          {/* KPI Cards — PRIMARY METRIC IS PERCENTAGE (%), QUANTITY IS EVIDENCE */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">
                {t('Qabuldagi brak %', 'Брак при приемке %', 'Incoming Defect %')}
              </span>
              <div className="text-xl font-black font-mono text-rose-600 mt-1">{fmtPct(kpis?.kg?.incomingDefectRate)}</div>
              <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
                {fmtQty(kpis?.kg?.incomingDefectQty)} / {fmtQty(kpis?.kg?.incomingBaseQty)}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">
                {t('Ishlab chiqarishdagi brak %', 'Брак в производстве %', 'Production Defect %')}
              </span>
              <div className="text-xl font-black font-mono text-rose-600 mt-1">{fmtPct(kpis?.kg?.productionDefectRate)}</div>
              <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
                {fmtQty(kpis?.kg?.productionDefectQty)} / {fmtQty(kpis?.kg?.productionBaseQty)}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">
                {t('Texnologik chiqindi %', 'Технологический отход %', 'Tech Waste %')}
              </span>
              <div className="text-xl font-black font-mono text-amber-600 mt-1">{fmtPct(kpis?.kg?.techWasteRate)}</div>
              <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
                {fmtQty(kpis?.kg?.techWasteQty)} / {fmtQty(kpis?.kg?.productionBaseQty)}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">
                {t('Ombordagi brak % & Dalolatnomalar', 'Складской брак % и Акты', 'Storage Defect % & Acts')}
              </span>
              <div className="text-xl font-black font-mono text-indigo-600 mt-1">
                {kpis?.kg?.storageDefectRate != null ? fmtPct(kpis.kg.storageDefectRate) : fmtQty(kpis?.kg?.storageDefectQty)}
              </div>
              <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
                {kpis?.totalActsCount || 0} {t('ta akt', 'актов', 'acts')} · {fmtQty(kpis?.dona?.totalDefectQty, 'dona')}
              </span>
            </div>
          </div>

          {/* Charts (Product Defect % & Top Defect % Batches with denominator context) */}
          {!selectedProduct && productChartData.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4">
                <h4 className="text-xs font-black text-slate-800 dark:text-white mb-3">
                  {t('Mahsulotlar kesimida brak & chiqindi %', 'Брак и отходы по продуктам %', 'Defect & Waste % by Product')}
                </h4>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={productChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} unit="%" />
                      <Tooltip />
                      <Bar dataKey="incomingRate" name={t('Qabul %', 'Приемка %', 'Incoming %')} fill="#f43f5e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="productionRate" name={t('Ishlab chiqarish %', 'Произв. %', 'Prod %')} fill="#e11d48" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="techWasteRate" name={t('Chiqindi %', 'Отход %', 'Waste %')} fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {topBatchesData.length > 0 && (
                <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4">
                  <h4 className="text-xs font-black text-slate-800 dark:text-white mb-3">
                    {t('Eng yuqori brak % li partiyalar (miqdor / maxraj bilan)', 'Партии с наибольшим браком %', 'Highest Defect % Batches (with base qty)')}
                  </h4>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {topBatchesData.map((b, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setSelectedProduct(b.product)
                          setSelectedBatch(b.batch)
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-dark-800 hover:bg-rose-50 dark:hover:bg-rose-950/20 flex items-center justify-between text-xs border border-slate-200 dark:border-dark-700 cursor-pointer"
                      >
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{b.label}</span>
                        <span className="font-mono text-rose-600 font-black shrink-0 ml-2">
                          {b.rate}% ({b.qty} / {b.base} {localizeUnit(b.unit, lang)})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Breadcrumb & Toolbar */}
          <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {selectedProduct ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProduct(null)
                      setSelectedBatch(null)
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-dark-800 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
                  >
                    <ArrowLeft size={13} />
                    {t('Barcha mahsulotlar', 'Все продукты', 'All Products')}
                  </button>
                  <ChevronRight size={14} className="text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setSelectedBatch(null)}
                    className={`px-2.5 py-1 rounded-lg font-bold ${selectedBatch ? 'bg-indigo-50 text-indigo-700' : 'bg-indigo-600 text-white'}`}
                  >
                    {getProductLabel(selectedProduct)}
                  </button>
                  {selectedBatch && (
                    <>
                      <ChevronRight size={14} className="text-slate-400" />
                      <span className="px-2.5 py-1 rounded-lg font-bold bg-rose-600 text-white font-mono">
                        {selectedBatch.hasBatchNumber ? `#${selectedBatch.batchNumber}` : t('Partiyasiz', 'Без партии', 'No Batch')}
                      </span>
                    </>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('Mahsulot qidirish...', 'Поиск продукта...', 'Search product...')}
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-dark-800 p-1 rounded-xl font-bold">
                    {(['ALL', 'kg', 'dona'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setUnitFilter(u)}
                        className={`px-2.5 py-1 rounded-lg ${unitFilter === u ? 'bg-white dark:bg-dark-900 text-indigo-600 shadow-2xs' : 'text-slate-500'}`}
                      >
                        {u === 'ALL' ? t('Barchasi', 'Все', 'All') : localizeUnit(u, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button type="button" onClick={loadAnalytics} className="p-2 rounded-xl bg-slate-100 dark:bg-dark-800 text-slate-600">
              <RefreshCw size={13} />
            </button>
          </div>

          {/* LEVEL 1: PRODUCT TABLE */}
          {!selectedProduct && (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-dark-800 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-dark-750">
                  <tr>
                    <th className="p-3">{t('Mahsulot nomi', 'Продукт', 'Product')}</th>
                    <th className="p-3 text-right">{t('Tegishli bazaviy miqdor', 'Базовое кол-во', 'Base Qty')}</th>
                    <th className="p-3 text-right">{t('Qabul braki %', 'Брак приемки %', 'Incoming %')}</th>
                    <th className="p-3 text-right">{t('Ombor braki %', 'Склад. брак %', 'Storage %')}</th>
                    <th className="p-3 text-right">{t('Ishlab chiqarish braki %', 'Брак произв. %', 'Prod Defect %')}</th>
                    <th className="p-3 text-right">{t('Texnologik chiqindi %', 'Тех. отход %', 'Tech Waste %')}</th>
                    <th className="p-3 text-center">{t('Dalolatnomalar', 'Акты', 'Acts')}</th>
                    <th className="p-3 text-right">{t('Batafsil', 'Детали', 'Details')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-10 text-center text-slate-400">
                        {t('Tanlangan davr uchun brak yoki chiqindi qaydlari topilmadi.', 'Записей о браке и отходах не найдено.', 'No defect or waste records found.')}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.slice(0, prodScroll.visible).map((p) => (
                      <tr
                        key={p.canonicalId}
                        onClick={() => setSelectedProduct(p)}
                        className="hover:bg-rose-50/40 dark:hover:bg-dark-800/50 cursor-pointer transition-colors"
                      >
                        <td className="p-3 font-bold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2">
                            <Package size={14} className="text-indigo-500 shrink-0" />
                            <span>{getProductLabel(p)}</span>
                          </div>
                          {p.category === 'UNLINKED' && (
                            <span className="text-[10px] text-amber-600 block pl-5">
                              {t('Mahsulotga bog‘lanmagan tarixiy yozuvlar', 'Непривязанные исторические записи', 'Unlinked historical records')}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono">{p.relevantBaseQty > 0 ? fmtQty(p.relevantBaseQty, p.unit) : '—'}</td>
                        <td className="p-3 text-right font-mono">
                          <span className="font-bold text-rose-600 block">{fmtPct(p.incomingDefectRate)}</span>
                          <span className="text-[10px] text-slate-400">{fmtQty(p.incomingDefectQty, p.unit)}</span>
                        </td>
                        <td className="p-3 text-right font-mono">
                          <span className="font-bold text-rose-600 block">{fmtPct(p.storageDefectRate)}</span>
                          <span className="text-[10px] text-slate-400">{fmtQty(p.storageDefectQty, p.unit)}</span>
                        </td>
                        <td className="p-3 text-right font-mono">
                          <span className="font-bold text-rose-600 block">{fmtPct(p.productionDefectRate)}</span>
                          <span className="text-[10px] text-slate-400">{fmtQty(p.productionDefectQty, p.unit)}</span>
                        </td>
                        <td className="p-3 text-right font-mono">
                          <span className="font-bold text-amber-600 block">{fmtPct(p.techWasteRate)}</span>
                          <span className="text-[10px] text-slate-400">{fmtQty(p.techWasteQty, p.unit)}</span>
                        </td>
                        <td className="p-3 text-center font-bold">{p.actsCount} {t('ta', 'акт.', 'acts')}</td>
                        <td className="p-3 text-right text-indigo-600 font-bold">
                          {t('Partiyalar', 'Партии', 'Batches')} →
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <ScrollSentinel hasMore={prodScroll.hasMore} onMore={prodScroll.more} />
            </div>
          )}

          {/* LEVEL 2: BATCHES OF SELECTED PRODUCT */}
          {selectedProduct && !selectedBatch && (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl overflow-x-auto shadow-xs">
              <div className="p-4 border-b border-slate-200 dark:border-dark-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    {getProductLabel(selectedProduct)} — {t('Partiyalar kesimi (Level 2)', 'Разрез партий (Уровень 2)', 'Batch Breakdown (Level 2)')}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {t('Partiya raqami mavjud bo‘lmasa sun’iy partiya yaratilmaydi.', 'Если номер партии отсутствует, искусственная партия не создается.', 'No artificial batch is created if missing.')}
                  </p>
                </div>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-dark-800 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-dark-750">
                  <tr>
                    <th className="p-3">{t('Partiya raqami', 'Партия №', 'Batch #')}</th>
                    <th className="p-3">{t('Sana / Akt', 'Дата / Акт', 'Date / Act')}</th>
                    <th className="p-3">{t('Ta’minotchi', 'Поставщик', 'Supplier')}</th>
                    <th className="p-3 text-right">{t('Partiya miqdori', 'Объем партии', 'Batch Qty')}</th>
                    <th className="p-3 text-right">{t('Tasdiqlangan brak', 'Брак', 'Defect')}</th>
                    <th className="p-3 text-right">{t('Chiqindi', 'Отход', 'Tech Waste')}</th>
                    <th className="p-3 text-right">{t('Brak %', 'Брак %', 'Defect %')}</th>
                    <th className="p-3">{t('Sabab & Mas’ul', 'Причина / Отв.', 'Reason & Resp.')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                  {selectedProduct.batches.slice(0, batchScroll.visible).map((b) => (
                    <tr
                      key={b.batchKey}
                      onClick={() => setSelectedBatch(b)}
                      className="hover:bg-rose-50/40 dark:hover:bg-dark-800/50 cursor-pointer"
                    >
                      <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {b.hasBatchNumber ? `#${b.batchNumber}` : <span className="font-sans font-medium text-slate-400">{t('Partiyasiz', 'Без партии', 'No batch')}</span>}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">
                        <div>{b.receiptDate ? String(b.receiptDate).slice(0, 10).split('-').reverse().join('.') : '—'}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {b.actNumbers.length > 0
                            ? `${b.actNumbers.slice(0, 3).join(', ')}${b.actNumbers.length > 3 ? ` (+${b.actNumbers.length - 3})` : ''}`
                            : '—'}
                        </div>
                      </td>
                      <td className="p-3">{(lang === 'uz' ? toUzLatin(b.supplierName) : b.supplierName) || '—'}</td>
                      <td className="p-3 text-right font-mono">{fmtQty(b.batchTotalQty, b.unit)}</td>
                      <td className="p-3 text-right font-mono font-bold text-rose-600">{fmtQty(b.totalDefectQty, b.unit)}</td>
                      <td className="p-3 text-right font-mono text-amber-600">{fmtQty(b.techWasteQty, b.unit)}</td>
                      <td className="p-3 text-right font-mono font-black text-rose-600">{fmtPct(b.defectRatePercent)}</td>
                      <td className="p-3">
                        <div className="truncate max-w-xs">{b.reasons.length ? b.reasons.map(reasonText).join('; ') : reasonText(null)}</div>
                        <div className="text-[10px] text-slate-400">{(lang === 'uz' ? toUzLatin(b.responsiblePersons.join(', ')) : b.responsiblePersons.join(', ')) || '—'}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ScrollSentinel hasMore={batchScroll.hasMore} onMore={batchScroll.more} />
            </div>
          )}

          {/* LEVEL 3: ACTS & OPERATIONS OF SELECTED BATCH */}
          {selectedProduct && selectedBatch && (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl overflow-x-auto shadow-xs">
              <div className="p-4 border-b border-slate-200 dark:border-dark-800">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  {getProductLabel(selectedProduct)} · {selectedBatch.hasBatchNumber ? `#${selectedBatch.batchNumber}` : t('Partiya ko‘rsatilmagan', 'Без партии', 'No Batch')} — {t('Akt va Operatsiyalar (Level 3)', 'Акты и операции (Уровень 3)', 'Acts & Operations (Level 3)')}
                </h4>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-dark-800 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-dark-750">
                  <tr>
                    <th className="p-3">{t('Sana / Vaqt', 'Дата / Время', 'Date / Time')}</th>
                    <th className="p-3">{t('Akt №', 'Акт №', 'Act #')}</th>
                    <th className="p-3">{t('Bosqich / Turi', 'Этап / Тип', 'Stage / Type')}</th>
                    <th className="p-3 text-right">{t('Boshlang‘ich miqdor', 'База', 'Base Qty')}</th>
                    <th className="p-3 text-right">{t('Brak miqdori', 'Кол-во брака', 'Defect Qty')}</th>
                    <th className="p-3 text-right">{t('Brak %', 'Брак %', 'Defect %')}</th>
                    <th className="p-3">{t('Sabab', 'Причина', 'Reason')}</th>
                    <th className="p-3">{t('Mas’ul xodim', 'Ответственный', 'Responsible')}</th>
                    <th className="p-3">{t('Manba', 'Источник', 'Source')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                  {selectedBatch.acts.slice(0, actScroll.visible).map((a) => (
                    <tr key={a.id} onClick={() => setSelectedAct(a)} className="hover:bg-slate-50 dark:hover:bg-dark-800/40 cursor-pointer">
                      <td className="p-3 font-mono">{a.date} {a.time || ''}</td>
                      <td className="p-3 font-mono font-bold text-indigo-600">{a.actNumber || '—'}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-dark-800 font-bold text-[10px]">
                          {a.stage} · {a.wastageType === 'NATURAL_TECH_WASTE' ? t('Tex. chiqindi', 'Тех. отход', 'Tech Waste') : t('Brak', 'Брак', 'Defect')}
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono">{fmtQty(a.baseQty, a.unit)}</td>
                      <td className="p-3 text-right font-mono font-bold text-rose-600">{fmtQty(a.defectQty, a.unit)}</td>
                      <td className="p-3 text-right font-mono">{fmtPct(a.defectPercent)}</td>
                      <td className="p-3">{reasonText(a.reason)}</td>
                      <td className="p-3">{(lang === 'uz' ? toUzLatin(a.responsible) : a.responsible) || '—'}</td>
                      <td className="p-3 font-mono text-[10px] text-slate-400">{a.sourceRef}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ScrollSentinel hasMore={actScroll.hasMore} onMore={actScroll.more} />
            </div>
          )}

          {/* Act Detail Modal */}
          {selectedAct && (
            <div className="fixed inset-0 z-[110] bg-black/70 flex items-center justify-center p-4" onClick={() => setSelectedAct(null)}>
              <div className="bg-white dark:bg-dark-900 rounded-2xl max-w-md w-full p-5 space-y-3 border border-slate-200 dark:border-dark-700 text-xs" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-dark-800">
                  <h5 className="font-black text-sm">{selectedAct.actNumber || selectedAct.id}</h5>
                  <button type="button" onClick={() => setSelectedAct(null)}><X size={16} /></button>
                </div>
                <div className="space-y-1.5">
                  <p><b>{t('Sana:', 'Дата:', 'Date:')}</b> {selectedAct.date} {selectedAct.time || ''}</p>
                  <p><b>{t('Mahsulot:', 'Продукт:', 'Product:')}</b> {selectedAct.productName}</p>
                  <p><b>{t('Partiya:', 'Партия:', 'Batch:')}</b> {selectedAct.batchNumber || '—'}</p>
                  <p><b>{t('Miqdor:', 'Кол-во:', 'Quantity:')}</b> {fmtQty(selectedAct.defectQty, selectedAct.unit)} ({fmtPct(selectedAct.defectPercent)})</p>
                  <p><b>{t('Sabab:', 'Причина:', 'Reason:')}</b> {reasonText(selectedAct.reason)}</p>
                  <p><b>{t('Izoh:', 'Примечание:', 'Notes:')}</b> {selectedAct.notes || '—'}</p>
                  <p><b>{t('Mas’ul:', 'Ответственный:', 'Responsible:')}</b> {(lang === 'uz' ? toUzLatin(selectedAct.responsible) : selectedAct.responsible) || '—'}</p>
                  <p><b>{t('Holat:', 'Статус:', 'Status:')}</b> {selectedAct.approvalStatus}</p>
                  <p><b>{t('Manba hujjati:', 'Источник:', 'Source:')}</b> {selectedAct.sourceRef}</p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
