'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Package,
  X,
  Save,
  Loader2,
  RefreshCw,
  Camera,
  UploadCloud,
  Thermometer,
  Layers,
  Boxes,
  FlaskConical,
  Sparkles,
  FileText,
  Utensils,
  CheckCircle2
} from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { localizeUnit } from '@/lib/units'
import { useInfiniteTable, InfiniteTableFooter } from '@/components/common/InfiniteTable'
import { getProductName } from '@/lib/productTranslation'
import { matchesMultilingualSearch, resolveLocalizedProductName } from '@/lib/productI18n'

interface Product {
  id: number
  name: string
  nameUz?: string
  nameRu?: string
  nameEn?: string
  hasExplicitTranslation?: boolean
  code: string | null
  category: string | null
  unit: string
  imageUrl?: string | null
  minTemperature: number | null
  maxTemperature: number | null
  defaultPackaging: string | null
  defaultConclusion: string | null
  gost: string | null
  type: string
  isActive: boolean
  tier?: 'MAIN' | 'SECONDARY'
  totalArrivalKg?: number
  totalArrivalTonnes?: number
  deliveriesCount?: number
  lastArrivalDate?: string
  stockQuantity?: number | null
  stockSource?: 'DAILY_REPORT' | 'IN_OUT' | 'NO_OUTFLOW' | 'INCOMPLETE_OUTFLOW' | 'INCONSISTENT' | 'NO_DATA'
  stockAsOf?: string | null
  /** arrivals − recorded consumption; shown with ≈ when stockQuantity is unknown */
  stockEstimate?: number | null
}

// How the remaining stock was obtained (or why it is unknown) — shown under the number.
const STOCK_SOURCE_LABEL: Record<NonNullable<Product['stockSource']>, { uz: string; ru: string; en: string }> = {
  DAILY_REPORT: { uz: 'Kunlik hisobot', ru: 'Дневной отчёт', en: 'Daily report' },
  IN_OUT: { uz: 'Kirim − chiqim', ru: 'Приход − расход', en: 'In − out' },
  NO_OUTFLOW: { uz: 'Chiqim yuritilmaydi', ru: 'Расход не ведётся', en: 'Consumption not recorded' },
  INCOMPLETE_OUTFLOW: { uz: "Chiqim to'liq yozilmagan", ru: 'Расход записан не полностью', en: 'Consumption incomplete' },
  INCONSISTENT: { uz: "Chiqim kirimdan ko'p", ru: 'Расход больше прихода', en: 'Consumption exceeds receipts' },
  NO_DATA: { uz: "Ma'lumot yo'q", ru: 'Нет данных', en: 'No data' },
}

const formatQty = (n: number, unit: string, lang: string) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${localizeUnit(unit, lang)}`

/** Trusted remaining stock, or the computed figure marked as unreliable (≈), or nothing. */
function stockView(p: Product, lang: string): { text: string; flagged: boolean } | null {
  if (p.stockQuantity !== null && p.stockQuantity !== undefined) return { text: formatQty(p.stockQuantity, p.unit, lang), flagged: false }
  if (p.stockEstimate !== null && p.stockEstimate !== undefined) return { text: formatQty(p.stockEstimate, p.unit, lang), flagged: true }
  return null
}

function StockCell({ p, size }: { p: Product; size: 'sm' | 'xs' }) {
  const { lang, formatDual } = useLanguage()
  const v = stockView(p, lang)
  const label = p.stockSource ? STOCK_SOURCE_LABEL[p.stockSource] : null
  const reason = label ? formatDual(label.uz, label.ru, label.en) : ''
  const hint = v?.flagged
    ? formatDual(
        `Taxminiy: kirim − kunlik hisobotdagi chiqim. Haqiqiy qoldiq emas (${label?.uz ?? ''}).`,
        `Расчётно: приход − расход по дневному отчёту. Не фактический остаток (${label?.ru ?? ''}).`,
        `Estimate: receipts − daily-report consumption. Not an actual stock (${label?.en ?? ''}).`,
      )
    : undefined
  const color = !v ? 'text-slate-500' : v.flagged ? 'text-amber-400' : 'text-emerald-400'
  return (
    <div title={hint}>
      <div className={`font-black whitespace-nowrap ${size === 'sm' ? 'text-sm' : 'text-xs mt-0.5'} ${color}`}>
        {v ? (v.flagged ? `≈ ${v.text}` : v.text) : '—'}
      </div>
      {reason && (
        <div className={`${size === 'sm' ? 'text-[10px] whitespace-nowrap' : 'text-[9px] leading-tight'} mt-0.5 ${v?.flagged ? 'text-amber-500/80' : 'text-slate-400'}`}>
          {reason}
        </div>
      )}
    </div>
  )
}

const emptyForm = {
  name: '',
  nameUz: '',
  nameRu: '',
  nameEn: '',
  code: '',
  category: '',
  unit: 'kg',
  imageUrl: '',
  minTemperature: '',
  maxTemperature: '',
  defaultPackaging: '',
  defaultConclusion: 'Muvofiq',
  storageCondition: '',
  shelfLife: '',
  gost: '',
  description: '',
  type: 'RAW_MATERIAL',
  initialStock: '',
  initialBatchNumber: '',
  initialExpirationDate: '',
}

export default function ProductsContent({ canEdit = false }: { canEdit?: boolean }) {
  const { lang, formatDual, t } = useLanguage()
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'ALL' | 'RAW_MATERIAL' | 'PACKAGING' | 'CHEMICALS' | 'KITCHEN' | 'FINISHED_GOOD'>('ALL')
  // Main = the 14 core products; everything else is secondary
  const [tierView, setTierView] = useState<'MAIN' | 'SECONDARY' | 'ALL'>('MAIN')
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [previewImage, setPreviewImage] = useState<string | null>(null)

  const fetchProducts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/products?includeSecondary=1&includeStock=1', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setProducts(Array.isArray(data) ? data : [])
      } else {
        toast.error("Mahsulotlarni yuklashda xatolik")
      }
    } catch {
      toast.error('Tarmoq xatosi')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchProducts() }, [fetchProducts])

  // Summary statistics across products
  const mainCount = useMemo(() => products.filter((p) => p.tier !== 'SECONDARY').length, [products])
  const secondaryCount = products.length - mainCount
  const tierProducts = useMemo(
    () =>
      tierView === 'ALL'
        ? products
        : products.filter((p) => (tierView === 'SECONDARY' ? p.tier === 'SECONDARY' : p.tier !== 'SECONDARY')),
    [products, tierView]
  )

  const stats = useMemo(() => {
    const products = tierProducts
    const totalCount = products.length
    const rawCount = products.filter(p => (p.category || '').toLowerCase().includes('sabzavot') || (p.category || '').toLowerCase().includes('oziq') || (p.category || '').toLowerCase().includes('meva')).length
    const packagingCount = products.filter(p => (p.category || '').toLowerCase().includes('qadoq') || (p.category || '').toLowerCase().includes('idish')).length
    const chemCount = products.filter(p => (p.category || '').toLowerCase().includes('kimyo') || (p.category || '').toLowerCase().includes('gigiyena') || (p.category || '').toLowerCase().includes('dezinfeksiya')).length
    const totalTonnes = Math.round(products.reduce((acc, p) => acc + (p.totalArrivalTonnes || 0), 0) * 10) / 10

    return {
      totalCount,
      rawCount,
      packagingCount,
      chemCount,
      totalTonnes
    }
  }, [tierProducts])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return tierProducts.filter((p) => {
      // Tab filter
      if (activeTab === 'RAW_MATERIAL') {
        const cat = (p.category || '').toLowerCase()
        if (cat.includes('qadoq') || cat.includes('kimyo') || cat.includes('gigiyena') || p.type === 'KITCHEN' || p.type === 'FINISHED_GOOD') {
          return false
        }
      } else if (activeTab === 'PACKAGING') {
        const cat = (p.category || '').toLowerCase()
        if (!cat.includes('qadoq') && !cat.includes('idish')) return false
      } else if (activeTab === 'CHEMICALS') {
        const cat = (p.category || '').toLowerCase()
        if (!cat.includes('kimyo') && !cat.includes('gigiyena') && !cat.includes('dezinfeksiya')) return false
      } else if (activeTab === 'KITCHEN') {
        if (p.type !== 'KITCHEN') return false
      } else if (activeTab === 'FINISHED_GOOD') {
        if (p.type !== 'FINISHED_GOOD') return false
      }

      // Search query (with tolerance for айсберг / айзберг / aysberg / ayzberg)
      if (!q) return true
      if (matchesMultilingualSearch(p, q)) return true
      const normCat = (p.category || '').toLowerCase()
      const normGost = (p.gost || '').toLowerCase()
      return normCat.includes(q) || normGost.includes(q)
    })
  }, [tierProducts, activeTab, search])

  const productsPagination = useInfiniteTable(filtered, 12, [search, activeTab, tierView])

  function openNew() {
    setEditId(null)
    setForm({ ...emptyForm, type: activeTab === 'KITCHEN' ? 'KITCHEN' : activeTab === 'FINISHED_GOOD' ? 'FINISHED_GOOD' : 'RAW_MATERIAL' })
    setShowModal(true)
  }

  function openEdit(p: Product) {
    setEditId(p.id)
    setForm({
      name: p.name,
      nameUz: p.nameUz || getProductName(p.name, 'uz'),
      nameRu: p.nameRu || p.name,
      nameEn: p.nameEn || getProductName(p.name, 'en'),
      code: p.code || '',
      category: p.category || '',
      unit: p.unit,
      imageUrl: p.imageUrl || '',
      minTemperature: p.minTemperature != null ? String(p.minTemperature) : '',
      maxTemperature: p.maxTemperature != null ? String(p.maxTemperature) : '',
      defaultPackaging: p.defaultPackaging || '',
      defaultConclusion: p.defaultConclusion || 'Muvofiq',
      storageCondition: '',
      shelfLife: '',
      gost: p.gost || '',
      description: '',
      type: p.type || 'RAW_MATERIAL',
      initialStock: '',
      initialBatchNumber: '',
      initialExpirationDate: '',
    })
    setShowModal(true)
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setUploadingImage(true)
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: fd
      })
      const data = await res.json()
      if (data.url) {
        setForm(prev => ({ ...prev, imageUrl: data.url }))
        toast.success('Rasm yuklandi!')
      } else {
        toast.error(data.error || 'Rasm yuklashda xatolik')
      }
    } catch {
      toast.error('Rasm yuklashda tarmoq xatosi')
    } finally {
      setUploadingImage(false)
    }
  }

  async function handleSave() {
    if (!form.nameUz.trim() || !form.nameRu.trim() || !form.nameEn.trim()) {
      toast.error(formatDual("Uch tildagi (O'zbek, Rus, Ingliz) nomlarning barchasi kiritilishi shart!", "Обязательно заполните названия на 3 языках (UZ, RU, EN)!", "All 3 language names (UZ, RU, EN) are required!"))
      return
    }
    setSaving(true)
    try {
      const url = editId ? `/api/products/${editId}` : '/api/products'
      const method = editId ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, name: form.nameRu.trim() }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success(editId ? formatDual('Mahsulot yangilandi', 'Продукт обновлен', 'Product updated') : formatDual("Yangi mahsulot qo'shildi", 'Новый продукт добавлен', 'New product added'))
        setShowModal(false)
        fetchProducts()
      } else {
        toast.error(json.error || formatDual('Saqlashda xatolik', 'Ошибка сохранения', 'Failed to save'))
      }
    } catch { toast.error(formatDual('Xatolik', 'Ошибка', 'Error')) } finally { setSaving(false) }
  }

  async function handleDelete(id: number) {
    try {
      const res = await fetch(`/api/products/${id}`, { method: 'DELETE' })
      if (res.ok) { toast.success("Mahsulot o'chirildi"); fetchProducts() }
      else toast.error("O'chirishda xatolik")
    } catch { toast.error('Xatolik') } finally { setDeleteId(null) }
  }

  return (
    <div className="space-y-5 animate-enter max-w-7xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 p-5 sm:p-6 rounded-3xl shadow-sm dark:shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-3 py-1 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
              <Boxes size={14} />
              {formatDual("Kirim Nomenklaturasi", "Номенклатура прихода", "Inflow Catalog")}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {formatDual("Mahsulotlar & Xomashyo Katalogi", "Каталог продукции и сырья", "Products & Materials Registry")}
          </h1>
        </div>

        <button 
          onClick={openNew} 
          className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 px-5 py-3 rounded-2xl font-bold text-sm transition-all whitespace-nowrap active:scale-95"
        >
          <Plus size={18} />
          <span>{formatDual("Yangi Mahsulot", "Новый продукт", "New Product")}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-dark-900/90 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-dark-750 shadow-sm dark:shadow-lg">
          <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider block mb-1">
            {formatDual("Jami Nomenklatura", "Всего номенклатур", "Total SKU")}
          </span>
          <div className="text-lg sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
            {products.length} ta
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {formatDual(
              `Asosiy: ${mainCount} · Ikkilamchi: ${secondaryCount}`,
              `Основные: ${mainCount} · Второстепенные: ${secondaryCount}`,
              `Main: ${mainCount} · Secondary: ${secondaryCount}`
            )}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-900/90 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-dark-750 shadow-sm dark:shadow-lg">
          <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider block mb-1">
            {formatDual("Xomashyo & Oziq-ovqat", "Сырье и овощи", "Raw Vegetables")}
          </span>
          <div className="text-lg sm:text-2xl md:text-3xl font-black text-cyan-400">
            {stats.rawCount} tur
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {formatDual("Aysberg, Pomidor, Piyoz...", "Айсберг, Томаты, Лук...", "Iceberg, Tomato, Onion...")}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-900/90 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-dark-750 shadow-sm dark:shadow-lg">
          <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
            {formatDual("Qadoqlash & Idishlar", "Упаковка и тара", "Packaging")}
          </span>
          <div className="text-lg sm:text-2xl md:text-3xl font-black text-amber-400">
            {stats.packagingCount} tur
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {formatDual("Quti, paket, etiketka, yashik", "Коробки, пакеты, этикетки", "Boxes, bags, labels")}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-900/90 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-dark-750 shadow-sm dark:shadow-lg">
          <span className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider block mb-1">
            {formatDual("Kimyo & Dezinfeksiya", "Химия и дезинфекция", "Chemicals")}
          </span>
          <div className="text-lg sm:text-2xl md:text-3xl font-black text-indigo-400">
            {stats.chemCount} tur
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {formatDual("Xlor, kislota, gigiyena vositalari", "Хлор, кислоты, гигиена", "Chlorine, acid, hygiene")}
          </p>
        </div>
      </div>

      {/* Main / secondary switch */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'MAIN', uz: `Asosiy (${mainCount})`, ru: `Основные (${mainCount})`, en: `Main (${mainCount})` },
          { id: 'SECONDARY', uz: `Ikkilamchi (${secondaryCount})`, ru: `Второстепенные (${secondaryCount})`, en: `Secondary (${secondaryCount})` },
          { id: 'ALL', uz: `Barchasi (${products.length})`, ru: `Все (${products.length})`, en: `All (${products.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setTierView(t.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
              tierView === t.id
                ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm'
                : 'bg-white dark:bg-dark-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-dark-750 hover:border-emerald-400'
            }`}
          >
            {formatDual(t.uz, t.ru, t.en)}
          </button>
        ))}
      </div>

      {/* Filter and Tabs Section */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl shadow-sm overflow-hidden">
        {/* Category Tabs */}
        <div className="flex border-b border-slate-200 dark:border-dark-750 overflow-x-auto no-scrollbar bg-slate-50 dark:bg-dark-850/50">
          {[
            { id: 'ALL', icon: Layers, uz: `Barchasi (${tierProducts.length})`, ru: `Все (${tierProducts.length})`, en: `All (${tierProducts.length})` },
            { id: 'RAW_MATERIAL', icon: Package, uz: 'Xomashyo (Sabzavot)', ru: 'Сырье (Овощи)', en: 'Raw Materials' },
            { id: 'PACKAGING', icon: Boxes, uz: 'Qadoqlash & Idishlar', ru: 'Упаковка и тара', en: 'Packaging' },
            { id: 'CHEMICALS', icon: FlaskConical, uz: 'Kimyo & Gigiyena', ru: 'Химия и гигиена', en: 'Chemicals' },
            { id: 'KITCHEN', icon: Utensils, uz: 'Oshxona', ru: 'Кухня', en: 'Kitchen' },
            { id: 'FINISHED_GOOD', icon: CheckCircle2, uz: 'Jarayon (Tayyor GP)', ru: 'Готовая ГП', en: 'Finished Goods' },
          ].map((tab) => {
            const isSel = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 py-3 px-4 text-xs font-bold transition-all whitespace-nowrap border-b-2 ${
                  isSel
                    ? 'text-emerald-400 border-emerald-400 bg-emerald-500/10'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border-transparent hover:bg-slate-100 dark:hover:bg-dark-800'
                }`}
              >
                <tab.icon size={14} /> {formatDual(tab.uz, tab.ru, tab.en)}
              </button>
            )
          })}
        </div>

        {/* Search input */}
        <div className="p-3.5 flex items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={formatDual(
                "Nomi yoki kategoriyasi bo'yicha qidirish...",
                "Поиск по названию или категории...",
                "Search by name or category..."
              )}
              className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button 
            onClick={fetchProducts} 
            className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-dark-800 dark:hover:bg-dark-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-dark-700 transition-colors shrink-0"
            title="Yangilash"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-emerald-400' : ''} />
          </button>
        </div>
      </div>

      {/* Products Content: Dual View */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm dark:shadow-xl">
        {loading ? (
          <div className="p-3">
            {/* Mobile skeleton */}
            <div className="block sm:hidden divide-y divide-slate-100 dark:divide-dark-800">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-3.5 space-y-2.5 animate-pulse">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-dark-750" />
                      <div className="space-y-1">
                        <div className="h-4 w-28 bg-slate-200 dark:bg-dark-750 rounded" />
                        <div className="h-3 w-16 bg-slate-200 dark:bg-dark-750 rounded" />
                      </div>
                    </div>
                    <div className="h-5 w-16 bg-slate-200 dark:bg-dark-750 rounded-full" />
                  </div>
                  <div className="h-4 w-44 bg-slate-200 dark:bg-dark-750 rounded" />
                </div>
              ))}
            </div>
            {/* Desktop skeleton */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-dark-750 bg-slate-50 dark:bg-dark-800/50">
                    {Array.from({ length: 7 }).map((_, i) => (
                      <th key={i} className="p-3.5"><div className="h-4 w-24 bg-slate-200 dark:bg-dark-750 rounded animate-pulse" /></th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                  {Array.from({ length: 7 }).map((_, rIdx) => (
                    <tr key={rIdx} className="animate-pulse">
                      <td className="p-3.5"><div className="flex items-center gap-2.5"><div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-dark-750" /><div className="space-y-1"><div className="h-4 w-32 bg-slate-200 dark:bg-dark-750 rounded" /><div className="h-3 w-16 bg-slate-200 dark:bg-dark-750 rounded" /></div></div></td>
                      <td className="p-3.5"><div className="h-4 w-24 bg-slate-200 dark:bg-dark-750 rounded" /></td>
                      <td className="p-3.5"><div className="h-4 w-12 bg-slate-200 dark:bg-dark-750 rounded" /></td>
                      <td className="p-3.5"><div className="h-4 w-20 bg-slate-200 dark:bg-dark-750 rounded" /></td>
                      <td className="p-3.5"><div className="h-4 w-20 bg-slate-200 dark:bg-dark-750 rounded" /></td>
                      <td className="p-3.5 text-center"><div className="h-5 w-14 bg-emerald-200/50 dark:bg-emerald-950/40 rounded-full mx-auto" /></td>
                      <td className="p-3.5 text-right"><div className="h-7 w-16 bg-slate-200 dark:bg-dark-750 rounded-lg ml-auto" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Package size={44} className="mb-3 opacity-30" />
            <p className="font-semibold text-slate-400">{formatDual("Mahsulotlar topilmadi", "Ничего не найдено", "No products found")}</p>
          </div>
        ) : (
          <>
            {/* Mobile View: Touch Cards */}
            <div className="block sm:hidden divide-y divide-dark-750">
              {productsPagination.displayedItems.map((p, idx) => (
                <div key={p.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          onClick={() => setPreviewImage(p.imageUrl!)}
                          className="w-9 h-9 rounded-xl object-cover border border-dark-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-dark-800 border border-dark-700 flex items-center justify-center text-emerald-400 shrink-0">
                          <Package size={16} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-bold text-white text-xs truncate block">
                          {resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang })}
                          {p.tier === 'SECONDARY' ? (
                              <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-500/15 text-slate-400 border border-slate-500/30 align-middle">
                                {formatDual('Ikkilamchi', 'Второстеп.', 'Secondary')}
                              </span>
                            ) : (
                              <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 align-middle">
                                {formatDual('Asosiy', 'Основной', 'Main')}
                              </span>
                            )}
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span 
                            className="text-[10px] text-slate-400 truncate whitespace-nowrap shrink-0"
                            style={{ whiteSpace: 'nowrap', wordBreak: 'keep-all', overflowWrap: 'normal' }}
                          >
                            {p.category || 'Xomashyo'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-dark-800 text-[10px] font-bold text-emerald-400 border border-dark-700 shrink-0 font-mono">
                      {localizeUnit(p.unit, lang)}
                    </span>
                  </div>

                  {/* Kirim metrics */}
                  <div className="grid grid-cols-3 gap-2 bg-dark-800/60 p-2 rounded-xl border border-dark-700/60 text-center">
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">{formatDual('Qoldiq', 'Остаток', 'Stock')}</div>
                      <StockCell p={p} size="xs" />
                    </div>
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">Partiyalar</div>
                      <div className="font-bold text-slate-200 text-xs mt-0.5">
                        {p.deliveriesCount || 0} ta
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">Harorat Norma</div>
                      <div className="font-mono text-[10px] text-cyan-300 mt-0.5">
                        {p.minTemperature != null && p.maxTemperature != null ? `${p.minTemperature}-${p.maxTemperature}°C` : '-'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span />
                    {canEdit && <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEdit(p)}
                        className="px-2.5 py-1 rounded-lg bg-dark-800 hover:bg-dark-700 border border-dark-700 text-slate-300 hover:text-amber-400 text-xs font-bold transition-all flex items-center gap-1"
                      >
                        <Edit size={12} />
                        <span>Tahrirlash</span>
                      </button>
                      <button
                        onClick={() => setDeleteId(p.id)}
                        className="p-1 rounded-lg bg-dark-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-dark-700"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop View: Full Table */}
            <div className="hidden sm:block overflow-x-auto rounded-2xl border border-dark-750">
              <table className="w-full min-w-[1000px] text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-dark-800/60 border-b border-slate-200 dark:border-dark-750 text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-5 whitespace-nowrap min-w-[260px]">{formatDual("Mahsulot Nomi", "Наименование", "Product Name")}</th>
                    <th className="py-4 px-5 whitespace-nowrap min-w-[220px]">{formatDual("Kategoriya", "Категория", "Category")}</th>
                    <th className="py-4 px-5 text-center whitespace-nowrap min-w-[90px]">{formatDual("Birlik", "Ед. изм.", "Unit")}</th>
                    <th className="py-4 px-5 text-center whitespace-nowrap min-w-[160px]">{formatDual("Qoldiq", "Остаток", "Stock")}</th>
                    <th className="py-4 px-5 text-center whitespace-nowrap min-w-[110px]">{formatDual("Partiyalar", "Партий", "Batches")}</th>
                    <th className="py-4 px-5 text-center whitespace-nowrap min-w-[140px]">{formatDual("Harorat Norma", "Норма темп.", "Temp Norm")}</th>
                    <th className="py-4 px-5 text-right whitespace-nowrap min-w-[110px]">{formatDual("Amallar", "Действия", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-750">
                  {productsPagination.displayedItems.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-dark-800/40 transition-colors">
                      {/* Name & Photo */}
                      <td className="py-4 px-5 whitespace-nowrap min-w-[260px]">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              onClick={() => setPreviewImage(p.imageUrl!)}
                              className="w-10 h-10 rounded-xl object-cover border border-dark-700 cursor-pointer hover:opacity-80 transition shrink-0 shadow-sm"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-dark-800 border border-dark-700 flex items-center justify-center text-emerald-400 shrink-0">
                              <Package size={18} />
                            </div>
                          )}
                          <div className="whitespace-nowrap">
                            <span className="font-extrabold text-white text-sm block hover:text-emerald-400 transition-colors whitespace-nowrap">
                              {resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang })}
                              {p.tier === 'SECONDARY' ? (
                              <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-500/15 text-slate-400 border border-slate-500/30 align-middle">
                                {formatDual('Ikkilamchi', 'Второстеп.', 'Secondary')}
                              </span>
                            ) : (
                              <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 align-middle">
                                {formatDual('Asosiy', 'Основной', 'Main')}
                              </span>
                            )}
                            </span>
                            {p.imageUrl && (
                              <span className="text-[10px] text-teal-400 font-semibold flex items-center gap-1 mt-0.5 whitespace-nowrap">
                                <Camera size={10} /> Rasmli
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-4 px-5 whitespace-nowrap min-w-[220px]">
                        <span 
                          className="inline-flex items-center px-2.5 py-1 rounded-xl bg-dark-800 border border-dark-700 text-xs font-semibold text-slate-300 whitespace-nowrap shrink-0 select-none"
                          style={{ whiteSpace: 'nowrap', wordBreak: 'keep-all', overflowWrap: 'normal', display: 'inline-flex' }}
                        >
                          {p.category || '—'}
                        </span>
                      </td>

                      {/* Unit */}
                      <td className="py-4 px-5 text-center font-mono font-bold text-xs text-slate-300 whitespace-nowrap min-w-[90px]">
                        {localizeUnit(p.unit, lang)}
                      </td>

                      {/* Remaining stock: daily-report method (start + приход − расход) */}
                      <td className="py-4 px-5 text-center whitespace-nowrap min-w-[160px]">
                        <StockCell p={p} size="sm" />
                      </td>

                      {/* Deliveries Count */}
                      <td className="py-4 px-5 text-center whitespace-nowrap min-w-[110px]">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-dark-800 border border-dark-700 font-bold text-xs text-slate-200 whitespace-nowrap">
                          {p.deliveriesCount || 0} ta
                        </span>
                      </td>

                      {/* Temperature */}
                      <td className="py-4 px-5 text-center font-mono text-xs text-cyan-300 whitespace-nowrap min-w-[140px]">
                        {p.minTemperature != null && p.maxTemperature != null
                          ? `${p.minTemperature}°C — ${p.maxTemperature}°C`
                          : '—'}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-5 text-right whitespace-nowrap min-w-[110px]">
                        {canEdit && <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button 
                            onClick={() => openEdit(p)} 
                            className="p-2 rounded-xl bg-dark-800 hover:bg-dark-700 border border-dark-700 text-slate-400 hover:text-amber-400 transition-all cursor-pointer"
                            title="Tahrirlash"
                          >
                            <Edit size={14} />
                          </button>
                          <button 
                            onClick={() => setDeleteId(p.id)} 
                            className="p-2 rounded-xl bg-dark-800 hover:bg-rose-500/20 border border-dark-700 hover:border-rose-500/30 text-slate-400 hover:text-rose-400 transition-all cursor-pointer"
                            title="O'chirish"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Infinite Table Footer */}
        {!loading && filtered.length > 0 && (
          <InfiniteTableFooter
            currentCount={productsPagination.visibleCount}
            totalCount={productsPagination.totalCount}
            hasMore={productsPagination.hasMore}
            showAll={productsPagination.showAll}
            onLoadMore={productsPagination.loadMore}
            onToggleShowAll={productsPagination.toggleShowAll}
            sentinelRef={productsPagination.sentinelRef}
            pageSize={12}
            itemName={{ uz: 'mahsulot', ru: 'товаров', en: 'products' }}
          />
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-enter" onClick={() => setShowModal(false)}>
          <div className="bg-dark-900 border border-dark-700 rounded-3xl p-4 sm:p-6 max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-4 border-b border-dark-700 mb-5">
              <h3 className="font-bold text-white text-lg">
                {editId ? formatDual("Mahsulotni tahrirlash", "Редактировать продукт", "Edit Product") : formatDual("Yangi mahsulot qo'shish", "Новый продукт", "New Product")}
              </h3>
              <button onClick={() => setShowModal(false)} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-dark-800"><X size={20} /></button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 bg-dark-800/40 p-3.5 rounded-2xl border border-dark-700/80">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                    Mahsulot nomi — O&apos;zbekcha <span className="text-red-400">*</span>
                  </label>
                  <input
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="Masalan: Pomidor (Tomat)"
                    value={form.nameUz}
                    onChange={(e) => setForm(f => ({ ...f, nameUz: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                    Название товара — Русский <span className="text-red-400">*</span>
                  </label>
                  <input
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="Например: Томат"
                    value={form.nameRu}
                    onChange={(e) => setForm(f => ({ ...f, nameRu: e.target.value, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                    Product name — English <span className="text-red-400">*</span>
                  </label>
                  <input
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="e.g. Tomato"
                    value={form.nameEn}
                    onChange={(e) => setForm(f => ({ ...f, nameEn: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">{formatDual("Kodi", "Код", "Code")}</label>
                  <input
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500 font-mono"
                    placeholder="PRD-TOM-101"
                    value={form.code}
                    onChange={(e) => setForm(f => ({ ...f, code: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">{formatDual("Kategoriya", "Категория", "Category")}</label>
                  <input
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                    placeholder={formatDual("Sabzavot / Qadoqlash", "Овощи / Упаковка", "Vegetables / Packaging")}
                    value={form.category}
                    onChange={(e) => setForm(f => ({ ...f, category: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">{formatDual("Birlik", "Ед. изм.", "Unit")}</label>
                  <select
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                    value={form.unit}
                    onChange={(e) => setForm(f => ({ ...f, unit: e.target.value }))}
                  >
                    <option value="kg">{localizeUnit('kg', lang)}</option>
                    <option value="dona">{localizeUnit('dona', lang)}</option>
                    <option value="litr">{localizeUnit('litr', lang)}</option>
                    <option value="quti">{formatDual('quti', 'кор', 'box')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">{formatDual("Min Temp (°C)", "Мин Темп (°C)", "Min Temp (°C)")}</label>
                  <input
                    type="number"
                    step="any"
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500 font-mono"
                    placeholder="1.5"
                    value={form.minTemperature}
                    onChange={(e) => setForm(f => ({ ...f, minTemperature: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">{formatDual("Max Temp (°C)", "Макс Темп (°C)", "Max Temp (°C)")}</label>
                  <input
                    type="number"
                    step="any"
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500 font-mono"
                    placeholder="4.0"
                    value={form.maxTemperature}
                    onChange={(e) => setForm(f => ({ ...f, maxTemperature: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">{formatDual("GOST / Standart", "ГОСТ / Стандарт", "GOST / Standard")}</label>
                <input
                  className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500 font-mono"
                  placeholder="GOST 34298-2017"
                  value={form.gost}
                  onChange={(e) => setForm(f => ({ ...f, gost: e.target.value }))}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Mahsulot Rasmi (URL)</label>
                <div className="flex gap-2">
                  <input
                    className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="https://..."
                    value={form.imageUrl}
                    onChange={(e) => setForm(f => ({ ...f, imageUrl: e.target.value }))}
                  />
                  <label className="px-4 py-2.5 rounded-xl bg-dark-800 hover:bg-dark-700 border border-dark-700 text-slate-300 cursor-pointer flex items-center justify-center shrink-0">
                    <UploadCloud size={18} className={uploadingImage ? 'animate-pulse text-emerald-400' : ''} />
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-6 pt-4 border-t border-dark-700">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-400 hover:text-white bg-dark-800 hover:bg-dark-700 transition-colors flex-1"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/30 transition-all flex-1 disabled:opacity-50"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                <span>Saqlash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-enter" onClick={() => setDeleteId(null)}>
          <div className="bg-dark-900 border border-dark-700 rounded-3xl p-6 max-w-sm w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-white font-bold text-lg mb-2">Mahsulotni o'chirish</p>
            <p className="text-slate-400 text-sm mb-6">Ushbu mahsulotni ro'yxatdan o'chirishni tasdiqlaysizmi?</p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteId(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-400 hover:text-white bg-dark-800 hover:bg-dark-700 transition-colors flex-1"
              >
                Bekor qilish
              </button>
              <button
                onClick={() => handleDelete(deleteId)}
                className="px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition-all flex-1"
              >
                O'chirish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md" onClick={() => setPreviewImage(null)}>
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <img src={previewImage} alt="Preview" className="w-full max-h-[80vh] object-contain rounded-2xl border border-dark-700" />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-dark-900/80 border border-dark-700 text-white hover:bg-dark-800"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
