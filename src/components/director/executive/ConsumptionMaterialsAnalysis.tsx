'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Search,
  X,
  Scale,
  Boxes,
  Factory,
  ChefHat,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Sparkles,
} from 'lucide-react'
import { formatBatchNumber } from './IncomingMaterialsAnalysis'
import { localizeUnit } from '@/lib/units'
import { toUzLatin } from '@/lib/cyrillicToUz'
import {
  resolveProductMeta,
  getLocalizedName,
  getTrilingualInfo,
  formatTrilingualProductName,
  ProductMeta,
  ProductCategory,
} from '@/lib/productTaxonomy'
import { ScrollSentinel } from '@/components/common/InfiniteScroll'
import IssueBatchesCell from '../IssueBatchesCell'
import type { IssueBatch } from '@/lib/issueBatches'

export interface ConsumptionItem {
  id: string
  type: string
  productName: string
  batchNumber?: string
  rawBatch?: string
  quantityKg: number
  unit?: string
  date: string
  workshop?: string
  targetProducts?: string
  status?: string
  /** the deliveries it was taken from (FIFO), oldest first */
  batches?: IssueBatch[]
  unallocatedKg?: number
}

interface Props {
  /** period query of the dashboard: period, from, to */
  query: string
  lang?: string
  lockedCanonicalId?: string
}

interface ConsumptionSummaryResponse {
  totalKg: number
  totalDona: number
  count: number
  workshopsCount: number
  products: Array<{ canonicalId: string; rawNames: string[]; count: number; totalQty: number; unit: string; category: ProductCategory; workshops: string[] }>
}

interface ConsumptionPageResponse {
  records: ConsumptionItem[]
  total: number
  page: number
  totalPages: number
}

export interface ConsumptionProductSummary {
  canonicalId: string
  name: string
  rawNames: Set<string>
  meta: ProductMeta
  count: number
  totalQty: number
  unit: string
  category: ProductCategory
  workshops: Set<string>
}

export default function ConsumptionMaterialsAnalysis({
  query,
  lang = 'uz',
  lockedCanonicalId,
}: Props) {
  // Workshop (sex) and kitchen (oshxona) issues are separate lists; the workshop is shown first
  const [scope, setScope] = useState<'workshop' | 'kitchen'>('workshop')
  // shop names are stored in Uzbek; the standard ones are shown in the chosen language
  const shopName = (w?: string | null) => {
    const k = (w || '').trim().toLowerCase()
    if (!k || k === 'sex' || k === 'tayyorlash sexi') return lang === 'ru' ? 'Цех' : lang === 'en' ? 'Workshop' : (w || 'Sex')
    if (k === 'ishlab chiqarish') return lang === 'ru' ? 'Производство' : lang === 'en' ? 'Production' : (w as string)
    if (k === 'oshxona') return lang === 'ru' ? 'Кухня' : lang === 'en' ? 'Kitchen' : (w as string)
    return w as string
  }
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'PRIMARY' | 'SECONDARY' | 'kg' | 'dona'>('ALL')
  /** shown for one product only (the «Umumiy ma'lumotlar» page) */
  const [selectedCanonicalIdState, setSelectedCanonicalId] = useState<string>(lockedCanonicalId || '')
  const selectedCanonicalId = lockedCanonicalId || selectedCanonicalIdState
  const [productSearch, setProductSearch] = useState<string>('')
  const [search, setSearch] = useState<string>('')
  const [selectedItem, setSelectedItem] = useState<ConsumptionItem | null>(null)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState<number>(1)
  const pageSize = 25 // rows are loaded 25 at a time while scrolling

  // Totals + product list, then one page of the selected product's rows, from the server
  // (/api/director/consumption). The full row list is not sent to the browser.
  const [summary, setSummary] = useState<ConsumptionSummaryResponse | null>(null)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [pageData, setPageData] = useState<ConsumptionPageResponse | null>(null)
  const [loadedRecords, setLoadedRecords] = useState<ConsumptionItem[]>([])
  const [pageLoading, setPageLoading] = useState(false)
  const [debouncedSearch, setDebouncedSearch] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()
    setSummary(null)
    setSummaryError(null)
    fetch(`/api/director/consumption?${query}&scope=${scope}`, { signal: controller.signal })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Xatolik')
        setSummary(json)
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') setSummaryError(e?.message || 'Xatolik')
      })
    return () => controller.abort()
  }, [query, scope])

  // the other ledger (kitchen when the workshop is shown, and back): its total on the card that switches to it
  const otherScope = scope === 'workshop' ? 'kitchen' : 'workshop'
  const [otherSummary, setOtherSummary] = useState<ConsumptionSummaryResponse | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setOtherSummary(null)
    fetch(`/api/director/consumption?${query}&scope=${otherScope}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setOtherSummary(json))
      .catch(() => {})
    return () => controller.abort()
  }, [query, otherScope])

  useEffect(() => {
    if (!selectedCanonicalId) {
      setPageData(null)
      setLoadedRecords([])
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams(query)
    params.set('scope', scope)
    params.set('product', selectedCanonicalId)
    params.set('page', String(page))
    params.set('pageSize', String(pageSize))
    params.set('sort', sortOrder)
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim())
    setPageLoading(true)
    fetch(`/api/director/consumption?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Xatolik')
        setPageData(json.page || null)
        const got: ConsumptionItem[] = json.page?.records || []
        setLoadedRecords((prev) => (page <= 1 ? got : [...prev, ...got.filter((r) => !prev.some((p) => p.id === r.id))]))
        setPageLoading(false)
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') {
          setPageData(null)
          setPageLoading(false)
        }
      })
    return () => controller.abort()
  }, [query, scope, selectedCanonicalId, page, sortOrder, debouncedSearch])


  const allProductsSummary = useMemo<ConsumptionProductSummary[]>(() => {
    return (summary?.products || []).map((g) => {
      const meta = resolveProductMeta(g.rawNames[0] || g.canonicalId)
      return {
        canonicalId: g.canonicalId,
        name: lang === 'ru' ? meta.ru : lang === 'en' ? meta.en : meta.uz,
        rawNames: new Set(g.rawNames),
        meta,
        count: g.count,
        totalQty: g.totalQty,
        unit: g.unit,
        category: g.category,
        workshops: new Set(g.workshops),
      }
    })
  }, [summary, lang])

  // Filter products by selected unit tab & search
  const visibleProductsSummary = useMemo(() => {
    let list = allProductsSummary
    if (categoryFilter === 'PRIMARY') {
      list = list.filter((p) => p.category === 'PRIMARY')
    } else if (categoryFilter === 'SECONDARY') {
      list = list.filter((p) => p.category === 'SECONDARY')
    } else if (categoryFilter === 'kg') {
      list = list.filter((p) => p.unit === 'kg')
    } else if (categoryFilter === 'dona') {
      list = list.filter((p) => p.unit === 'dona')
    }

    if (productSearch.trim()) {
      const q = productSearch.toLowerCase().trim()
      list = list.filter((p) => {
        const tri = getTrilingualInfo(p.meta.uz, lang)
        return (
          p.name.toLowerCase().includes(q) ||
          p.meta.uz.toLowerCase().includes(q) ||
          p.meta.ru.toLowerCase().includes(q) ||
          p.meta.en.toLowerCase().includes(q) ||
          tri.secondary.toLowerCase().includes(q)
        )
      })
    }
    return list
  }, [allProductsSummary, categoryFilter, productSearch, lang])

  // Selected product summary stats
  const selectedProductSummary = useMemo(() => {
    if (!selectedCanonicalId) return null
    return allProductsSummary.find((p) => p.canonicalId === selectedCanonicalId) || null
  }, [allProductsSummary, selectedCanonicalId])

  // one product's page: its own issues only, never every product's
  const lockedGroup = lockedCanonicalId ? selectedProductSummary : undefined
  const totalKg = lockedCanonicalId ? (lockedGroup && lockedGroup.unit === 'kg' ? lockedGroup.totalQty : 0) : summary?.totalKg ?? 0
  const totalDona = lockedCanonicalId ? (lockedGroup && lockedGroup.unit === 'dona' ? lockedGroup.totalQty : 0) : summary?.totalDona ?? 0
  const recordsCount = lockedCanonicalId ? lockedGroup?.count ?? 0 : summary?.count ?? 0
  const otherGroup = lockedCanonicalId ? otherSummary?.products.find((p) => p.canonicalId === lockedCanonicalId) : undefined
  const otherTotal: { qty: number; unit: string } | null = !otherSummary
    ? null
    : lockedCanonicalId
      ? { qty: otherGroup?.totalQty ?? 0, unit: otherGroup?.unit ?? lockedGroup?.unit ?? 'kg' }
      : { qty: otherSummary.totalKg, unit: 'kg' }
  const switchScope = (next: 'workshop' | 'kitchen') => {
    if (scope === next) return
    setScope(next)
    setSelectedCanonicalId('')
    setSearch('')
    setProductSearch('')
    setPage(1)
  }

  const paginatedRecords: ConsumptionItem[] = loadedRecords
  const filteredTotal = pageData?.total ?? 0
  const totalPages = pageData?.totalPages ?? 1

  const formatQty = (val: number, unit = 'kg') => {
    const u = localizeUnit(unit, lang)
    if (unit === 'dona') {
      return `${Math.round(val).toLocaleString('uz-UZ')} ${u}`
    }
    return `${val.toLocaleString('uz-UZ', { maximumFractionDigits: 1 })} ${u}`
  }

  const formatKgOnly = (val: number) =>
    val.toLocaleString('uz-UZ', { maximumFractionDigits: 1 })

  return (
    <div className="space-y-4">
      {/* Workshop / kitchen switch (workshop by default) */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-dark-800 rounded-xl">
        {([
          { id: 'workshop', icon: Factory, label: lang === 'ru' ? 'Цех' : lang === 'en' ? 'Workshop' : 'Sex' },
          { id: 'kitchen', icon: ChefHat, label: lang === 'ru' ? 'Кухня' : lang === 'en' ? 'Kitchen' : 'Oshxona' },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => switchScope(t.id)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              scope === t.id ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <t.icon size={14} />
            {t.label}
          </button>
        ))}
      </div>
      {summaryError && (
        <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
          {summaryError}
        </div>
      )}
      {!summary && !summaryError && (
        <div className="text-xs text-slate-400 animate-pulse">{lang === 'ru' ? 'Загрузка расхода…' : lang === 'en' ? 'Loading consumption…' : 'Chiqim yuklanmoqda…'}</div>
      )}
      {/* 1. Top Stats Cards - Separating KG and DONA */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Xomashyo sarfi (KG) */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
          <div className="flex justify-between items-center text-[11px] font-bold text-slate-500">
            <span>{lang === 'ru' ? 'Вес (Сырье)' : lang === 'en' ? 'Weight (Raw)' : 'Vazn (Xomashyo)'}</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Scale size={14} />
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
            {formatKgOnly(totalKg)} {localizeUnit('kg', lang)}
          </div>
        </div>

        {/* Card 2: Qadoq sarfi (DONA) */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
          <div className="flex justify-between items-center text-[11px] font-bold text-slate-500">
            <span>{lang === 'ru' ? 'Штучные материалы' : lang === 'en' ? 'Unit Items (Pcs)' : 'Dona (Qadoq va tara)'}</span>
            <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
              <Boxes size={14} />
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono">
            {Math.round(totalDona).toLocaleString('uz-UZ')} {localizeUnit('dona', lang)}
          </div>
        </div>

        {/* Card 3: Chiqim operatsiyalari soni */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
          <div className="flex justify-between items-center text-[11px] font-bold text-slate-500">
            <span>{lang === 'ru' ? 'Операции расхода' : lang === 'en' ? 'Consumption ops' : 'Jami chiqim operatsiyalari'}</span>
            <div className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <FileText size={14} />
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-slate-900 dark:text-white font-mono">
            {recordsCount.toLocaleString('uz-UZ')} {lang === 'ru' ? 'операций' : lang === 'en' ? 'ops' : 'ta'}
          </div>
        </div>

        {/* Card 4: the other ledger — the kitchen when the workshop is shown, the workshop when the kitchen is */}
        <button
          type="button"
          onClick={() => switchScope(otherScope)}
          className="p-3.5 rounded-2xl text-left bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs hover:border-blue-400 transition-colors"
        >
          <div className="flex justify-between items-center text-[11px] font-bold text-slate-500">
            <span>
              {otherScope === 'kitchen'
                ? lang === 'ru' ? 'На кухню' : lang === 'en' ? 'To the kitchen' : 'Oshxonaga berildi'
                : lang === 'ru' ? 'В цех' : lang === 'en' ? 'To the workshop' : 'Sexga berildi'}
            </span>
            <div className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
              {otherScope === 'kitchen' ? <ChefHat size={14} /> : <Factory size={14} />}
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-slate-900 dark:text-white font-mono">
            {otherTotal ? formatQty(otherTotal.qty, otherTotal.unit) : '…'}
          </div>
          <div className="mt-0.5 text-[11px] font-bold text-blue-600 dark:text-blue-400">
            {lang === 'ru' ? 'Показать →' : lang === 'en' ? 'Show →' : "Ko'rish →"}
          </div>
        </button>
      </div>

      {/* 2. Filter Toolbar */}
      <div className="p-3 rounded-2xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          {lockedCanonicalId ? null : selectedCanonicalId ? (
            <button
              onClick={() => {
                setSelectedCanonicalId('')
                setSearch('')
                setPage(1)
              }}
              className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors flex items-center gap-1.5 shadow-xs"
            >
              &larr; {lang === 'ru' ? 'Все продукты' : lang === 'en' ? 'All products' : 'Barcha mahsulotlar'}
            </button>
          ) : (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-dark-800 rounded-xl flex-wrap">
              <button
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  categoryFilter === 'ALL'
                    ? 'bg-white dark:bg-dark-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {lang === 'ru' ? 'Все позиции' : lang === 'en' ? 'All' : 'Barchasi'} ({allProductsSummary.length})
              </button>
              <button
                onClick={() => setCategoryFilter('PRIMARY')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  categoryFilter === 'PRIMARY'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
                }`}
              >
                <Sparkles size={13} />
                <span>{lang === 'ru' ? 'Основное сырье' : lang === 'en' ? 'Primary raw' : 'Asosiy xomashyo'}</span>
                <span className="opacity-80 text-[11px]">
                  ({allProductsSummary.filter((p) => p.category === 'PRIMARY').length})
                </span>
              </button>
              <button
                onClick={() => setCategoryFilter('SECONDARY')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  categoryFilter === 'SECONDARY'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-indigo-600'
                }`}
              >
                <Boxes size={13} />
                <span>{lang === 'ru' ? 'Вторичные материалы / тара' : lang === 'en' ? 'Secondary / packaging' : 'Ikkilamchi mahsulotlar'}</span>
                <span className="opacity-80 text-[11px]">
                  ({allProductsSummary.filter((p) => p.category === 'SECONDARY').length})
                </span>
              </button>
              <button
                onClick={() => setCategoryFilter('kg')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  categoryFilter === 'kg'
                    ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Scale size={12} />
                <span>{localizeUnit('kg', lang)}</span>
              </button>
              <button
                onClick={() => setCategoryFilter('dona')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  categoryFilter === 'dona'
                    ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Boxes size={12} />
                <span>{localizeUnit('dona', lang)}</span>
              </button>
            </div>
          )}

          {selectedProductSummary && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-slate-900 dark:text-white px-2">
                {selectedProductSummary.name}
              </span>
            </div>
          )}
        </div>

        {selectedCanonicalId ? (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder={lang === 'ru' ? 'Поиск по партии / цеху...' : lang === 'en' ? 'Search by batch / workshop...' : 'Partiya / sex bo‘yicha qidirish...'}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-52 sm:w-60"
              />
            </div>
          </div>
        ) : (
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder={lang === 'ru' ? 'Поиск продукта (UZ / RU / EN)...' : lang === 'en' ? 'Search product (UZ / RU / EN)...' : 'Mahsulotni qidirish (UZ / RU / EN)...'}
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-48 sm:w-64"
            />
          </div>
        )}
      </div>

      {/* 3. Product Cards Grid */}
      {!selectedCanonicalId ? (
        <div className="rounded-3xl border border-slate-200 dark:border-dark-750 bg-white dark:bg-dark-900 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 dark:border-dark-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <span>
                  {categoryFilter === 'PRIMARY'
                    ? lang === 'ru' ? 'Основное сырье и овощи в расходе' : lang === 'en' ? 'Main raw materials and vegetables used' : 'Asosiy xomashyo va sabzavotlar sarfi'
                    : categoryFilter === 'SECONDARY'
                    ? lang === 'ru' ? 'Вторичные материалы и тара в расходе' : lang === 'en' ? 'Secondary materials and packaging used' : 'Ikkilamchi mahsulotlar va taralar sarfi'
                    : lang === 'ru' ? 'Вся продукция и тара в расходе (Унифицированные)' : lang === 'en' ? 'All products and packaging used (unified)' : 'Ishlab chiqarishga sarflangan barcha mahsulotlar'}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {visibleProductsSummary.length} {lang === 'ru' ? 'позиций' : lang === 'en' ? 'items' : 'ta mahsulot'}
                </span>
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 divide-x divide-y divide-slate-100 dark:divide-dark-800">
            {visibleProductsSummary.map((row) => (
              <button
                key={row.canonicalId}
                onClick={() => {
                  setSelectedCanonicalId(row.canonicalId)
                  setSearch('')
                  setPage(1)
                }}
                className="p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-dark-800/80 transition-colors group flex items-center justify-between gap-4 cursor-pointer min-h-[72px]"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                    {formatTrilingualProductName(row.meta, lang)}
                  </span>
                </div>

                <div className="flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 shrink-0">
                  <span>{lang === 'ru' ? 'Подробнее' : lang === 'en' ? 'Details' : 'Batafsil'}</span>
                  <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            ))}
          </div>

          {!visibleProductsSummary.length && (
            <div className="p-12 text-center text-sm text-slate-400">
              {lang === 'ru' ? 'Данные расхода не найдены.' : lang === 'en' ? 'No usage data found.' : 'Chiqim ma’lumotlari topilmadi.'}
            </div>
          )}
        </div>
      ) : (
        /* 4. Inside Product: Filtered Records Table */
        <div className="space-y-3">
          <div className="p-4 rounded-3xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-dark-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  {lang === 'ru' ? 'Расход по выбранному продукту' : lang === 'en' ? 'Usage for the selected product' : 'Tanlangan mahsulot sarfi'}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedProductSummary?.name}
                </h2>
              </div>
              <span
                className={`text-xs font-black uppercase px-2.5 py-1 rounded-xl ${
                  selectedProductSummary?.unit === 'dona'
                    ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800'
                    : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                }`}
              >
                {selectedProductSummary?.unit === 'dona'
                  ? (lang === 'ru' ? 'ШТ' : lang === 'en' ? 'PCS' : 'DONA')
                  : (lang === 'ru' ? 'ВЕС' : lang === 'en' ? 'WEIGHT' : 'VAZN')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-dark-800 border border-slate-200/70 dark:border-dark-700/70">
                <span className="text-[10px] font-bold text-slate-400 uppercase">
                  {lang === 'ru' ? 'Общий расход' : lang === 'en' ? 'Total used' : 'Jami chiqim hajmi'}
                </span>
                <div className="mt-1 text-lg sm:text-xl font-black font-mono text-blue-600 dark:text-blue-400">
                  {formatQty(selectedProductSummary?.totalQty || 0, selectedProductSummary?.unit)}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-dark-800 border border-slate-200/70 dark:border-dark-700/70">
                <span className="text-[10px] font-bold text-slate-400 uppercase">
                  {lang === 'ru' ? 'Операций' : lang === 'en' ? 'Operations' : 'Chiqim operatsiyalari'}
                </span>
                <div className="mt-1 text-lg sm:text-xl font-black font-mono text-slate-900 dark:text-white">
                  {selectedProductSummary?.count || 0} {lang === 'ru' ? 'опер.' : lang === 'en' ? 'ops' : 'ta'}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-3xl border border-slate-200 dark:border-dark-750 bg-white dark:bg-dark-900 shadow-2xs">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-dark-800 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th
                    className="p-3.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
                    onClick={() => setSortOrder((p) => (p === 'asc' ? 'desc' : 'asc'))}
                  >
                    <div className="flex items-center gap-1">
                      <span>{lang === 'ru' ? 'Дата' : lang === 'en' ? 'Date' : 'Sana'}</span>
                      <ArrowUpDown size={12} />
                    </div>
                  </th>
                  <th className="p-3.5">{lang === 'ru' ? 'Наименование' : lang === 'en' ? 'Name' : 'Nomi'}</th>
                  <th className="p-3.5">{lang === 'ru' ? 'Цех' : lang === 'en' ? 'Workshop' : 'Qabul qilgan sex'}</th>
                  <th className="p-3.5 text-right">{lang === 'ru' ? 'Количество / Вес' : lang === 'en' ? 'Quantity / Weight' : 'Miqdor / Vazn'}</th>
                  <th className="p-3.5">{lang === 'ru' ? 'Номер партии' : lang === 'en' ? 'Batch No.' : 'Partiya raqami'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                {paginatedRecords.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedItem(item)}
                    className="hover:bg-blue-50/50 dark:hover:bg-dark-800/60 cursor-pointer transition-colors"
                  >
                    <td className="p-3.5 font-mono text-slate-900 dark:text-white">
                      <span className="font-bold">{item.date}</span>
                    </td>
                    <td className="p-3.5 font-bold text-slate-900 dark:text-white">
                      <div>
                        <span>{getLocalizedName(item.productName, lang)}</span>
                        {lang !== 'uz' && item.productName !== getLocalizedName(item.productName, lang) && (
                          <span className="text-[10px] text-slate-400 block font-normal">
                            {item.productName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 text-slate-700 dark:text-slate-300 font-medium">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                        {shopName(item.workshop)}
                      </span>
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatQty(item.quantityKg, item.unit)}
                    </td>
                    <td className="p-3.5 font-mono">
                      {item.batches ? (
                        <IssueBatchesCell batches={item.batches} unallocatedKg={item.unallocatedKg} unit={localizeUnit(item.unit || 'kg', lang)} lang={lang} />
                      ) : (() => {
                        const bInfo = formatBatchNumber(item.batchNumber, item.rawBatch, lang)
                        return bInfo.isMissing ? (
                          <span className="font-medium px-2 py-0.5 rounded-lg text-xs bg-slate-100 dark:bg-dark-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-dark-700 inline-flex items-center">
                            {bInfo.text}
                          </span>
                        ) : (
                          <span className="font-bold px-2 py-0.5 rounded-lg text-xs bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 inline-flex items-center">
                            {bInfo.text}
                          </span>
                        )
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!paginatedRecords.length && (
              <div className="p-12 text-center text-sm text-slate-400">
                {pageLoading ? (lang === 'ru' ? 'Загрузка…' : lang === 'en' ? 'Loading…' : 'Yuklanmoqda…') : lang === 'ru' ? 'Записи расхода не найдены.' : lang === 'en' ? 'No usage records found.' : 'Chiqim yozuvlari topilmadi.'}
              </div>
            )}

            <ScrollSentinel hasMore={!!pageData && page < totalPages} loading={pageLoading} onMore={() => setPage((p) => p + 1)} shown={paginatedRecords.length} total={filteredTotal} label={lang === 'ru' ? 'Всего записей' : lang === 'en' ? 'Total records' : 'Jami yozuv'} />
          </div>
        </div>
      )}

      {/* 5. Detail Drawer Modal */}
      {selectedItem && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[130] bg-black/60 p-4 flex justify-end backdrop-blur-sm"
          onClick={() => setSelectedItem(null)}
        >
          <aside
            className="w-full max-w-xl h-full overflow-y-auto bg-white dark:bg-dark-900 p-5 shadow-2xl rounded-l-3xl border-l border-slate-200 dark:border-dark-750"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b pb-3 border-slate-200 dark:border-dark-750">
              <div>
                <p className="text-[11px] font-black tracking-wider text-blue-600 uppercase">
                  {lang === 'ru' ? 'Сведения о расходе' : lang === 'en' ? 'Usage details' : 'Chiqim tafsilotlari'}
                </p>
                <h3 className="font-mono font-black text-xl text-slate-900 dark:text-white">
                  {selectedItem.batches?.length
                    ? `№${selectedItem.batches[selectedItem.batches.length - 1].batch ?? '—'}`
                    : formatBatchNumber(selectedItem.batchNumber, selectedItem.rawBatch, lang).text}
                </h3>
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-dark-800"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 text-xs">
              <Detail
                label={lang === 'ru' ? 'Продукт' : lang === 'en' ? 'Product' : 'Mahsulot'}
                value={`${getLocalizedName(selectedItem.productName, lang)} (${selectedItem.productName})`}
              />
              {!selectedItem.batches && (
                <Detail
                  label={lang === 'ru' ? 'Номер партии' : lang === 'en' ? 'Batch No.' : 'Partiya raqami'}
                  value={formatBatchNumber(selectedItem.batchNumber, selectedItem.rawBatch, lang).text}
                />
              )}
              <Detail
                label={lang === 'ru' ? 'Цех-получатель' : lang === 'en' ? 'Receiving workshop' : 'Qabul qilgan sex'}
                value={shopName(selectedItem.workshop)}
              />
              <Detail label={lang === 'ru' ? 'Дата' : lang === 'en' ? 'Date' : 'Sana'} value={selectedItem.date} />
              <Detail
                label={lang === 'ru' ? 'Количество / Вес' : lang === 'en' ? 'Quantity / Weight' : 'Miqdori / Vazni'}
                value={formatQty(selectedItem.quantityKg, selectedItem.unit)}
              />
            </div>

            {selectedItem.batches && (selectedItem.batches.length > 0 || (selectedItem.unallocatedKg || 0) > 0) && (
              <div className="rounded-2xl border border-slate-200 dark:border-dark-750 overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-dark-850 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  {lang === 'ru' ? 'Из каких партий (FIFO)' : lang === 'en' ? 'From batches (FIFO)' : 'Qaysi partiyalardan (FIFO)'}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-dark-800">
                  {[...selectedItem.batches].reverse().map((b, i) => (
                    <div key={i} className="flex justify-between gap-3 px-3.5 py-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{b.batch ? `№${b.batch}` : lang === 'ru' ? 'Партия не указана' : lang === 'en' ? 'No batch' : 'Partiya yozilmagan'}</div>
                        <div className="text-slate-500">
                          {b.supplier ? (lang === 'uz' ? toUzLatin(b.supplier) : b.supplier) : '—'} · {b.arrivalDate.split('-').reverse().join('.')}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-100">{formatQty(b.kg, selectedItem.unit)}</div>
                    </div>
                  ))}
                  {(selectedItem.unallocatedKg || 0) > 0 && (
                    <div className="flex justify-between gap-3 px-3.5 py-2 text-xs">
                      <div className="text-slate-500">{lang === 'ru' ? 'Из прежнего остатка' : lang === 'en' ? 'From earlier stock' : 'Oldingi qoldiqdan'}</div>
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-100">{formatQty(selectedItem.unallocatedKg || 0, selectedItem.unit)}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-dark-800">
              <a
                href="/shop-report"
                className="inline-flex text-xs font-bold text-blue-600 hover:underline"
              >
                {lang === 'ru'
                  ? 'Перейти в журнал прихода и расхода →'
                  : lang === 'en'
                  ? 'Go to incoming and outgoing report log →'
                  : 'Kirim va chiqim hisoboti jurnaliga o‘tish →'}
              </a>
            </div>
          </aside>
        </div>,
        document.body
      )}
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-[10px] text-slate-400 font-semibold">{label}</span>
      <span className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">{value}</span>
    </div>
  )
}
