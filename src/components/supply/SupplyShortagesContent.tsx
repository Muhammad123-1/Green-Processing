'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  Plus,
  Send,
  Building2,
  Calendar,
  X,
  ChevronRight,
  Sparkles,
  Info,
  DollarSign,
  ArrowRight,
  Filter,
  Layers,
  Phone,
  ShoppingCart
} from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import { useLanguage } from '@/components/providers/LanguageProvider'

interface RequisitionItem {
  id: number
  productId: number
  supplierId: number | null
  supplierName: string | null
  quantity: number
  unit: string | null
  expectedDate: string
  timeRange: string | null
  status: string
  notes: string | null
  warehouseNotes?: string | null
  price?: number | null
  currentStock: number | null
  /** computed figure when currentStock is not reliable (shown with ⚠) */
  currentStockEstimate?: number | null
  stockSource?: string
  stage: 'PENDING_SUPPLIER' | 'DISPATCHED_TO_SUPPLIER' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED'
  createdAt: string
  product: {
    id: number
    name: string
    code: string | null
    category: string | null
    unit: string | null
    minStockLevel: number | null
  }
  supplier: {
    id: number
    name: string
    phone: string | null
    category: string
  } | null
  inspections?: Array<{
    id: number
    actNumber: string
    inspectionDate: string
    quantity: number
    status: string
  }>
}

export type StockSignal = 'RED' | 'YELLOW' | 'GREEN' | 'ESTIMATE' | 'UNKNOWN'

interface StockSignalProduct {
  id: number
  name: string
  code: string | null
  category: string | null
  unit: string
  minStockLevel: number | null
  /** trusted remaining stock; null when unknown */
  stock: number | null
  /** receipts − daily-report consumption; unreliable when stock is null */
  stockEstimate: number | null
  stockSource: string
  signal: StockSignal
  topSupplierName: string | null
  topSupplierId: number | null
}

const STOCK_SOURCE_LABEL: Record<string, [string, string, string]> = {
  DAILY_REPORT: ['Kunlik hisobot', 'Дневной отчёт', 'Daily report'],
  IN_OUT: ['Kirim − chiqim', 'Приход − расход', 'In − out'],
  NO_OUTFLOW: ['Chiqim yuritilmaydi', 'Расход не ведётся', 'Consumption not recorded'],
  INCOMPLETE_OUTFLOW: ["Chiqim to'liq yozilmagan", 'Расход записан не полностью', 'Consumption incomplete'],
  INCONSISTENT: ["Chiqim kirimdan ko'p", 'Расход больше прихода', 'Consumption exceeds receipts'],
  NO_DATA: ["Ma'lumot yo'q", 'Нет данных', 'No data'],
}

export type SupplyShortagesView = 'requisitions' | 'stock'

interface SupplierOption {
  id: number
  name: string
  shortName: string | null
  phone: string | null
  category: string
  address: string | null
}

/**
 * Warehouse requisitions (Order) → supplier assignment → delivery, and stock signals.
 * The surrounding Supply page owns the tab ("view").
 */
export default function SupplyShortagesContent({ view, onViewChange }: { view: SupplyShortagesView; onViewChange: (v: SupplyShortagesView) => void }) {
  const { lang, formatDual, formatUnit } = useLanguage()

  // Helper to round floating point numbers (e.g. 11.700000000045 -> 11.7)
  const formatQty = (val: number | string | null | undefined): string => {
    if (val === null || val === undefined || val === '') return '—' // unknown, never a fake 0
    const num = typeof val === 'number' ? val : parseFloat(String(val))
    if (isNaN(num)) return '—'
    const rounded = Math.round(num * 10) / 10
    return rounded.toLocaleString('en-US', { maximumFractionDigits: 1 })
  }

  const activeTab = view
  const setActiveTab = onViewChange
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Data states
  const [requisitions, setRequisitions] = useState<RequisitionItem[]>([])
  const [stockSignals, setStockSignals] = useState<StockSignalProduct[]>([])
  const [signalFilter, setSignalFilter] = useState<'ATTENTION' | 'ESTIMATE' | 'ALL'>('ATTENTION')
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([])

  const uniqueSuppliers = useMemo(() => {
    const seen = new Set<string>()
    return suppliers.filter(s => {
      const k = s.name.trim().toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [suppliers])
  const [metrics, setMetrics] = useState({
    pendingRequisitions: 0,
    dispatchedToSupplier: 0,
    deliveredOrders: 0,
    depletedCount: 0,
    lowCount: 0
  })

  // Filters
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<'ALL' | 'PENDING_SUPPLIER' | 'DISPATCHED' | 'IN_TRANSIT' | 'DELIVERED'>('ALL')

  // Dispatch / Assign Supplier Modal
  const [dispatchModalItem, setDispatchModalItem] = useState<RequisitionItem | null>(null)
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('')
  const [orderQuantity, setOrderQuantity] = useState<string>('')
  const [deliveryDate, setDeliveryDate] = useState<string>('')
  const [deliveryTimeRange, setDeliveryTimeRange] = useState<string>('09:00 - 12:00')
  const [agreedPrice, setAgreedPrice] = useState<string>('')
  const [supplyNotes, setSupplyNotes] = useState<string>('')
  const [submittingDispatch, setSubmittingDispatch] = useState(false)

  // Quick Order for zero-stock catalog item modal
  const [directOrderItem, setDirectOrderItem] = useState<StockSignalProduct | null>(null)
  const [directSubmitting, setDirectSubmitting] = useState(false)

  useEffect(() => {
    fetchShortagesData()
  }, [])

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDispatchModalItem(null)
        setDirectOrderItem(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const applyData = (data: any) => {
    setRequisitions(data.requisitions || [])
    setStockSignals(data.stockSignals || [])
    setSuppliers(data.suppliers || [])
    if (data.metrics) setMetrics(data.metrics)
  }

  const fetchShortagesData = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/supply/shortages')
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || formatDual("Ma'lumotlarni yuklashda xatolik", 'Ошибка при загрузке данных', 'Failed to load data'))
      applyData(data)
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || formatDual("Ma'lumotlarni yuklashda xatolik", "Ошибка при загрузке данных", "Failed to load data"))
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const res = await fetch('/api/supply/shortages', { cache: 'reload' })
      if (!res.ok) throw new Error()
      applyData(await res.json())
      toast.success(formatDual("Ma'lumotlar yangilandi", "Данные обновлены", "Data updated"))
    } catch {
      toast.error(formatDual("Yangilashda xatolik", "Ошибка обновления", "Update error"))
    } finally {
      setRefreshing(false)
    }
  }

  /** Stock text: trusted number, or ⚠ computed figure, or — */
  const stockText = (stock: number | null | undefined, estimate: number | null | undefined, unit: string | null | undefined) => {
    const u = formatUnit(unit || 'kg')
    if (stock !== null && stock !== undefined) return { text: `${formatQty(stock)} ${u}`, flagged: false }
    if (estimate !== null && estimate !== undefined) return { text: `⚠ ${formatQty(estimate)} ${u}`, flagged: true }
    return { text: '—', flagged: false }
  }
  const sourceLabel = (source: string | undefined) => {
    const l = STOCK_SOURCE_LABEL[source || 'NO_DATA'] || STOCK_SOURCE_LABEL.NO_DATA
    return formatDual(l[0], l[1], l[2])
  }

  // Open modal to assign supplier to requisition
  const handleOpenDispatchModal = (item: RequisitionItem) => {
    setDispatchModalItem(item)
    setSelectedSupplierId(item.supplierId ? item.supplierId.toString() : '')
    setOrderQuantity(item.quantity.toString())

    const expDate = new Date(item.expectedDate)
    const validDate = !isNaN(expDate.getTime()) ? expDate.toISOString().split('T')[0] : ''
    setDeliveryDate(validDate || new Date().toISOString().split('T')[0])
    setDeliveryTimeRange(item.timeRange || '09:00 - 12:00')
    setAgreedPrice(item.price ? item.price.toString() : '')
    setSupplyNotes(item.supplierId && item.notes ? item.notes : '')
  }

  // Submit Supplier Assignment / Order Dispatch
  const handleConfirmDispatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dispatchModalItem || !selectedSupplierId) {
      toast.error(formatDual("Iltimos, ta'minotchini tanlang", "Пожалуйста, выберите поставщика", "Please select a supplier"))
      return
    }

    const numQty = parseFloat(orderQuantity)
    if (isNaN(numQty) || numQty <= 0) {
      toast.error(formatDual("Miqdorni to'g'ri kiriting", "Укажите корректное количество", "Enter valid quantity"))
      return
    }

    setSubmittingDispatch(true)
    try {
      const res = await fetch('/api/supply/shortages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: dispatchModalItem.id,
          supplierId: parseInt(selectedSupplierId),
          quantity: numQty,
          expectedDate: deliveryDate,
          timeRange: deliveryTimeRange,
          price: agreedPrice ? parseFloat(agreedPrice) : null,
          notes: supplyNotes
        })
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(
          data.message ||
          formatDual(
            "Buyurtma ta'minotchiga muvaffaqiyatli jo'natildi! Ta'minotchi portalida aks etdi.",
            "Заказ успешно отправлен поставщику и появился в его личном кабинете!",
            "Order successfully dispatched to supplier portal!"
          )
        )
        setDispatchModalItem(null)
        fetchShortagesData()
      } else {
        toast.error(data.error || "Xatolik yuz berdi")
      }
    } catch {
      toast.error("Tarmoq xatosi")
    } finally {
      setSubmittingDispatch(false)
    }
  }

  // Open direct order modal from out of stock list
  const handleOpenDirectOrder = (prod: StockSignalProduct) => {
    setDirectOrderItem(prod)
    setSelectedSupplierId(prod.topSupplierId ? prod.topSupplierId.toString() : '')
    // Suggest the product's own minimum level; otherwise the user enters the quantity
    setOrderQuantity(prod.minStockLevel && prod.minStockLevel > 0 ? prod.minStockLevel.toString() : '')

    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    setDeliveryDate(tomorrow.toISOString().split('T')[0])
    setDeliveryTimeRange('09:00 - 12:00')
    setAgreedPrice('')
    setSupplyNotes('')
  }

  // Submit direct purchase order
  const handleConfirmDirectOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!directOrderItem) return

    const numQty = parseFloat(orderQuantity)
    if (isNaN(numQty) || numQty <= 0) {
      toast.error("Miqdorni to'g'ri kiriting")
      return
    }

    setDirectSubmitting(true)
    try {
      const res = await fetch('/api/supply/shortages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: directOrderItem.id,
          supplierId: selectedSupplierId ? parseInt(selectedSupplierId) : null,
          quantity: numQty,
          expectedDate: deliveryDate,
          timeRange: deliveryTimeRange,
          price: agreedPrice ? parseFloat(agreedPrice) : null,
          notes: supplyNotes
        })
      })

      const data = await res.json()
      if (res.ok) {
        toast.success(
          formatDual(
            "Buyurtma muvaffaqiyatli shakllantirildi va ta'minotchi portaliga jo'natildi!",
            "Заказ успешно оформлен и передан в кабинет поставщика!",
            "Order created and sent to supplier portal!"
          )
        )
        setDirectOrderItem(null)
        fetchShortagesData()
      } else {
        toast.error(data.error || "Xatolik yuz berdi")
      }
    } catch {
      toast.error("Tarmoq xatosi")
    } finally {
      setDirectSubmitting(false)
    }
  }

  // Filtered Requisitions
  const filteredRequisitions = useMemo(() => {
    return requisitions.filter(item => {
      // Stage filter
      if (stageFilter === 'PENDING_SUPPLIER' && item.stage !== 'PENDING_SUPPLIER') return false
      if (stageFilter === 'DISPATCHED' && item.stage !== 'DISPATCHED_TO_SUPPLIER') return false
      if (stageFilter === 'IN_TRANSIT' && item.stage !== 'IN_TRANSIT') return false
      if (stageFilter === 'DELIVERED' && item.stage !== 'DELIVERED') return false

      // Search filter
      if (search.trim()) {
        const q = search.toLowerCase()
        const prodMatch = (item.product?.name || '').toLowerCase().includes(q)
        const supMatch = (item.supplier?.name || item.supplierName || '').toLowerCase().includes(q)
        const noteMatch = (item.notes || '').toLowerCase().includes(q)
        const idMatch = `#${item.id}`.includes(q)
        if (!prodMatch && !supMatch && !noteMatch && !idMatch) return false
      }

      return true
    })
  }, [requisitions, stageFilter, search])

  // Stock signals: attention = nothing left or at/below minimum (trusted stock only)
  const filteredSignals = useMemo(() => {
    const q = search.trim().toLowerCase()
    const order: Record<StockSignal, number> = { RED: 0, YELLOW: 1, ESTIMATE: 2, UNKNOWN: 3, GREEN: 4 }
    return stockSignals
      .filter((p) =>
        signalFilter === 'ALL' ? true : signalFilter === 'ESTIMATE' ? p.signal === 'ESTIMATE' || p.signal === 'UNKNOWN' : p.signal === 'RED' || p.signal === 'YELLOW'
      )
      .filter((p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.topSupplierName || '').toLowerCase().includes(q)
      )
      .sort((a, b) => order[a.signal] - order[b.signal] || a.name.localeCompare(b.name))
  }, [stockSignals, signalFilter, search])
  const signalCount = (pred: (p: StockSignalProduct) => boolean) => stockSignals.filter(pred).length

  const renderStageBadge = (stage: string, supName: string | null) => {
    switch (stage) {
      case 'PENDING_SUPPLIER':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-dark-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-dark-700">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <span>{formatDual("Ta'minotchi biriktirilmagan", "Требуется поставщик", "Supplier Needed")}</span>
          </span>
        )
      case 'DISPATCHED_TO_SUPPLIER':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
            <Clock size={12} className="text-slate-500 dark:text-slate-400" />
            <span>{formatDual(`Ta'minotchiga yuborildi (${supName || 'Biriktirilgan'})`, `Отправлено (${supName || 'Поставщику'})`, `Dispatched (${supName || 'Supplier'})`)}</span>
          </span>
        )
      case 'IN_TRANSIT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
            <Truck size={12} className="text-slate-500 dark:text-slate-400" />
            <span>{formatDual("Yo'lda (Haydovchi chiqqan)", "В пути (Выехал)", "In Transit")}</span>
          </span>
        )
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
            <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />
            <span>{formatDual("Omborga yetkazildi", "Доставлено на склад", "Delivered")}</span>
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-dark-700">
            {stage}
          </span>
        )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* 2. KPI / Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Pending Supplier Assignment */}
        <div
          onClick={() => { setActiveTab('requisitions'); setStageFilter('PENDING_SUPPLIER'); }}
          className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 hover:border-slate-400 dark:hover:border-dark-600 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {formatDual("Ta'minotchi Kutilmoqda", "Ждут поставщика", "Need Supplier")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 flex items-center justify-center text-slate-600 dark:text-slate-400">
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 dark:text-white">
            {metrics.pendingRequisitions}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            {formatDual("Ombor so'ragan, buyurtma berish kerak", "Заявки со склада без поставщика", "Warehouse requests without supplier")}
          </p>
        </div>

        {/* Card 2: Depleted Warehouse Stock (0 kg) */}
        <div
          onClick={() => { setActiveTab('stock'); setSignalFilter('ATTENTION') }}
          className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 hover:border-slate-400 dark:hover:border-dark-600 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {formatDual("Tugagan / kam qolgan", "Нет / мало на складе", "Out / low stock")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 flex items-center justify-center text-slate-600 dark:text-slate-400">
              <Package size={17} />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 dark:text-white">
            {metrics.depletedCount + metrics.lowCount}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            {formatDual(`Tugagan: ${metrics.depletedCount} · Me'yordan kam: ${metrics.lowCount}`, `Нет: ${metrics.depletedCount} · Ниже нормы: ${metrics.lowCount}`, `Out: ${metrics.depletedCount} · Below min: ${metrics.lowCount}`)}
          </p>
        </div>

        {/* Card 3: Dispatched to Supplier */}
        <div
          onClick={() => { setActiveTab('requisitions'); setStageFilter('DISPATCHED'); }}
          className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 hover:border-slate-400 dark:hover:border-dark-600 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {formatDual("Ta'minotchiga Berilgan", "Передано поставщику", "Sent to Supplier")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 flex items-center justify-center text-slate-600 dark:text-slate-400">
              <Truck size={17} />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 dark:text-white">
            {metrics.dispatchedToSupplier}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            {formatDual("Portal orqali kutilmoqda yoki yo'lda", "В личном кабинете или в пути", "In supplier portal or transit")}
          </p>
        </div>

        {/* Card 4: Delivered */}
        <div
          onClick={() => { setActiveTab('requisitions'); setStageFilter('DELIVERED'); }}
          className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 hover:border-slate-400 dark:hover:border-dark-600 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {formatDual("Omborga Yetkazildi", "Доставлено на склад", "Delivered")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-750 flex items-center justify-center text-slate-600 dark:text-slate-400">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 dark:text-white">
            {metrics.deliveredOrders}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            {formatDual("Bajarilgan buyurtmalar", "Выполненные заявки", "Completed requisitions")}
          </p>
        </div>
      </div>

      {/* 3. Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 border-b border-slate-200 dark:border-dark-750 pb-3">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            placeholder={formatDual("Mahsulot, ta'minotchi bo'yicha qidirish...", "Поиск по товару, поставщику...", "Search product, supplier...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 shadow-xs"
          />
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700 transition-all shadow-xs cursor-pointer self-end sm:self-auto"
          title={formatDual("Yangilash", "Обновить", "Refresh")}
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin text-slate-600' : 'text-slate-500 dark:text-slate-400'} />
        </button>
      </div>

      {/* 4. Sub-filters for Requisitions */}
      {activeTab === 'requisitions' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setStageFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
              stageFilter === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-white dark:bg-dark-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-dark-750 hover:bg-slate-50 dark:hover:bg-dark-800'
            }`}
          >
            {formatDual("Barchasi", "Все", "All")} ({requisitions.length})
          </button>

          <button
            onClick={() => setStageFilter('PENDING_SUPPLIER')}
            className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
              stageFilter === 'PENDING_SUPPLIER'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-white dark:bg-dark-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-dark-750 hover:bg-slate-50 dark:hover:bg-dark-800'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <span>{formatDual("Ta'minotchi biriktirish kerak", "Нужен поставщик", "Need Supplier")}</span> ({metrics.pendingRequisitions})
          </button>

          <button
            onClick={() => setStageFilter('DISPATCHED')}
            className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
              stageFilter === 'DISPATCHED'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-white dark:bg-dark-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-dark-750 hover:bg-slate-50 dark:hover:bg-dark-800'
            }`}
          >
            <Clock size={12} className="text-slate-400" />
            <span>{formatDual("Ta'minotchiga yuborilgan", "Передано поставщику", "Dispatched")}</span> ({metrics.dispatchedToSupplier})
          </button>

          <button
            onClick={() => setStageFilter('DELIVERED')}
            className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
              stageFilter === 'DELIVERED'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-white dark:bg-dark-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-dark-750 hover:bg-slate-50 dark:hover:bg-dark-800'
            }`}
          >
            <CheckCircle2 size={12} className="text-emerald-500" />
            <span>{formatDual("Yetkazildi", "Доставлено", "Delivered")}</span> ({metrics.deliveredOrders})
          </button>
        </div>
      )}

      {/* 5. TAB 1: REQUISITIONS LIST */}
      {activeTab === 'requisitions' && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-16 text-center">
              <RefreshCw size={36} className="animate-spin text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {formatDual("Talabnomalar yuklanmoqda...", "Загрузка заявок...", "Loading requisitions...")}
              </p>
            </div>
          ) : filteredRequisitions.length === 0 ? (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-16 text-center">
              <CheckCircle2 size={40} className="mx-auto text-slate-400 mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                {formatDual("Hozircha kutilayotgan talabnomalar yo'q", "Нет активных заявок со склада", "No pending requisitions")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {formatDual(
                  "Ombor xodimlari mahsulot tugadi deb talabnoma yuborganda ular shu yerda paydo bo'ladi.",
                  "Когда склад запросит сырье, заявки сразу появятся на этой странице для назначения поставщика.",
                  "When warehouse staff submits an out-of-stock request, it will appear here for supplier assignment."
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredRequisitions.map((item) => {
                const needsSupplier = item.stage === 'PENDING_SUPPLIER'

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-5 sm:p-6 transition-all shadow-xs hover:border-slate-300 dark:hover:border-dark-700"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Product & Requisition details */}
                      <div className="space-y-3 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-400 dark:text-slate-500">
                            #{item.id}
                          </span>
                          <span className="text-slate-300 dark:text-dark-600">•</span>
                          {renderStageBadge(item.stage, item.supplier?.name || item.supplierName)}
                          <span className="text-slate-300 dark:text-dark-600">•</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Calendar size={12} className="text-slate-400" />
                            {new Date(item.createdAt).toLocaleDateString()} ({new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-4">
                          <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                            {item.product?.name || "Noma'lum mahsulot"}
                          </h3>
                          <span className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
                            {item.product?.category || "Xomashyo"} {item.product?.code ? `(${item.product.code})` : ''}
                          </span>
                        </div>

                        {/* Inventory Context Pill */}
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700">
                            <span className="text-slate-500 dark:text-slate-400">{formatDual('Ombordagi qoldiq:', 'Остаток на складе:', 'Stock:')}</span>
                            {(() => {
                              const st = stockText(item.currentStock, item.currentStockEstimate, item.unit)
                              return (
                                <span className={`font-bold ${st.flagged ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`} title={sourceLabel(item.stockSource)}>
                                  {st.text}
                                </span>
                              )
                            })()}
                          </div>

                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700">
                            <span className="text-slate-500 dark:text-slate-400">Ombor so'ragan miqdor:</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {formatQty(item.quantity)} {formatUnit(item.unit || 'kg')}
                            </span>
                          </div>

                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700">
                            <span className="text-slate-500 dark:text-slate-400">Muddati:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {new Date(item.expectedDate).toLocaleDateString()} ({item.timeRange || '09:00 - 12:00'})
                            </span>
                          </div>
                        </div>

                        {/* Omborchi notes (Warehouse Izohi) */}
                        {(item.warehouseNotes || (!item.supplierId && item.notes)) && (
                          <div className="p-3 bg-slate-50 dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700 text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-bold text-slate-600 dark:text-slate-400 block mb-0.5">📦 Omborchi izohi:</span>
                            <p className="italic text-slate-800 dark:text-slate-200">"{item.warehouseNotes || item.notes}"</p>
                          </div>
                        )}

                        {/* Ta'minotchi notes (Supply notes to supplier) */}
                        {item.supplierId && item.notes && (
                          <div className="p-3 bg-slate-50 dark:bg-dark-850 rounded-xl border border-slate-200 dark:border-dark-700 text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-bold text-slate-600 dark:text-slate-400 block mb-0.5">🚚 Ta'minotchi uchun ko'rsatma:</span>
                            <p className="italic text-slate-800 dark:text-slate-200">"{item.notes}"</p>
                          </div>
                        )}
                      </div>

                      {/* Right: Supplier Card & Action Button */}
                      <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-200 dark:border-dark-750">
                        {/* Supplier Info if assigned */}
                        {item.supplierId ? (
                          <div className="text-left lg:text-right bg-slate-50 dark:bg-dark-850 p-3 rounded-xl border border-slate-200 dark:border-dark-700 min-w-[200px]">
                            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block tracking-wider">
                              Biriktirilgan Ta'minotchi
                            </span>
                            <Link
                              href={`/suppliers/${item.supplierId}`}
                              className="font-bold text-sm text-slate-900 dark:text-white hover:text-slate-600 dark:hover:text-slate-300 flex items-center lg:justify-end gap-1 mt-0.5 transition-colors"
                            >
                              <Building2 size={13} className="text-slate-400" />
                              <span>{item.supplier?.name || item.supplierName}</span>
                            </Link>
                            {item.supplier?.phone && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center lg:justify-end gap-1 mt-0.5">
                                <Phone size={11} /> {item.supplier.phone}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="text-left lg:text-right bg-slate-50 dark:bg-dark-850 p-3 rounded-xl border border-slate-200 dark:border-dark-700">
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                              Ta'minotchi biriktirilmagan
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Buyurtmani ta'minotchiga jo'nating
                            </span>
                          </div>
                        )}

                        {/* Action buttons */}
                        <div className="flex items-center gap-2">
                          {needsSupplier ? (
                            <button
                              onClick={() => handleOpenDispatchModal(item)}
                              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                            >
                              <Send size={13} />
                              <span>{formatDual("Ta'minotchiga Buyurtma Berish", "Отправить заказ поставщику", "Dispatch to Supplier")}</span>
                            </button>
                          ) : item.stage === 'DELIVERED' || item.stage === 'CANCELLED' ? null : (
                            <button
                              onClick={() => handleOpenDispatchModal(item)}
                              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 text-slate-700 dark:text-slate-300 font-bold text-xs border border-slate-200 dark:border-dark-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <span>{formatDual("Tahrirlash / Qayta yuborish", "Изменить поставщика", "Re-assign / Edit")}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. TAB 2: STOCK SIGNALS (same stock as the Products page) */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            {([
              ['ATTENTION', formatDual("Tugagan / me'yordan kam", 'Нет / ниже нормы', 'Out / below min'), signalCount((p) => p.signal === 'RED' || p.signal === 'YELLOW')],
              ['ESTIMATE', formatDual('⚠ Qoldiq aniq emas', '⚠ Остаток не точен', '⚠ Stock not reliable'), signalCount((p) => p.signal === 'ESTIMATE' || p.signal === 'UNKNOWN')],
              ['ALL', formatDual('Barchasi', 'Все', 'All'), stockSignals.length],
            ] as const).map(([key, label, n]) => (
              <button
                key={key}
                onClick={() => setSignalFilter(key)}
                className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
                  signalFilter === key
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                    : 'bg-white dark:bg-dark-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-dark-750 hover:bg-slate-50 dark:hover:bg-dark-800'
                }`}
              >
                {label} ({n})
              </button>
            ))}
          </div>

          <div className="p-4 bg-slate-50 dark:bg-dark-850 border border-slate-200 dark:border-dark-750 rounded-2xl text-xs text-slate-700 dark:text-slate-300 flex items-center gap-3 shadow-xs">
            <Info size={16} className="flex-shrink-0 text-slate-400" />
            <span>
              {formatDual(
                "Qoldiq Mahsulotlar sahifasidagi bilan bir xil: kunlik hisobot (boshlang'ich + kirim − chiqim). ⚠ belgili raqamlar taxminiy — chiqim to'liq yozilmagani uchun haqiqiy qoldiq emas.",
                'Остаток тот же, что на странице «Продукты»: дневной отчёт (начало + приход − расход). Цифры с ⚠ — расчётные, не фактический остаток.',
                'Same stock as the Products page: daily report (opening + receipts − consumption). Figures marked ⚠ are estimates, not actual stock.'
              )}
            </span>
          </div>

          {loading ? (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-16 text-center">
              <RefreshCw size={36} className="animate-spin text-slate-400 mx-auto mb-3" />
            </div>
          ) : filteredSignals.length === 0 ? (
            <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-12 text-center text-sm text-slate-500">
              {formatDual("Bu filtr bo'yicha mahsulot yo'q", 'Нет товаров по фильтру', 'No products for this filter')}
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSignals.map((prod) => {
              const st = stockText(prod.stock, prod.stockEstimate, prod.unit)
              const badge =
                prod.signal === 'RED' ? ['bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900', formatDual('Tugagan', 'Нет на складе', 'Out of stock')]
                : prod.signal === 'YELLOW' ? ['bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900', formatDual("Me'yordan kam", 'Ниже нормы', 'Below minimum')]
                : prod.signal === 'GREEN' ? ['bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900', formatDual('Yetarli', 'Достаточно', 'Sufficient')]
                : ['bg-slate-100 text-slate-600 border-slate-200 dark:bg-dark-800 dark:text-slate-300 dark:border-dark-700', formatDual('⚠ Aniq emas', '⚠ Не точно', '⚠ Not reliable')]
              return (
              <div
                key={prod.id}
                className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700 rounded-2xl p-5 shadow-xs transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${badge[0]}`}>
                      {badge[1]}
                    </span>
                  </div>

                  <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                    {prod.name}
                  </h4>
                  <p className="text-xs text-slate-500 mb-4">
                    {prod.category || 'Xomashyo'}
                  </p>

                  <div className="space-y-1.5 p-3 bg-slate-50 dark:bg-dark-800/60 rounded-xl border border-slate-200 dark:border-dark-700 text-xs mb-4">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{formatDual('Joriy qoldiq:', 'Остаток:', 'Stock:')}</span>
                      <span className={`font-bold text-right ${st.flagged ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
                        {st.text}
                        <span className="block text-[10px] font-medium text-slate-400">{sourceLabel(prod.stockSource)}</span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{formatDual("Minimal me'yor:", 'Мин. норма:', 'Minimum:')}</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{prod.minStockLevel && prod.minStockLevel > 0 ? `${formatQty(prod.minStockLevel)} ${formatUnit(prod.unit)}` : formatDual('Kiritilmagan', 'Не задан', 'Not set')}</span>
                    </div>
                    {prod.topSupplierName && (
                      <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-dark-700">
                        <span className="text-slate-500">{formatDual("Doimiy ta'minotchi:", 'Основной поставщик:', 'Main supplier:')}</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[150px]">{prod.topSupplierName}</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => handleOpenDirectOrder(prod)}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                >
                  <ShoppingCart size={14} />
                  <span>{formatDual("Ta'minotchiga Buyurtma Berish", "Заказать у поставщика", "Order From Supplier")}</span>
                </button>
              </div>
              )
            })}
          </div>
          )}
        </div>
      )}

      {/* 7. MODAL: ASSIGN SUPPLIER & DISPATCH ORDER TO SUPPLIER PORTAL */}
      {dispatchModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm animate-enter overflow-y-auto"
          onClick={() => setDispatchModalItem(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-3xl shadow-2xl p-5 sm:p-6 my-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-dark-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 flex items-center justify-center text-slate-700 dark:text-slate-300">
                  <Send size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatDual("Ta'minotchiga Buyurtma Jo'natish", "Отправка заказа поставщику", "Dispatch Order to Supplier")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatDual("Buyurtma ta'minotchining shaxsiy kabinetida aks etadi", "Заказ поступит в личный кабинет поставщика", "Order flows to supplier portal")}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDispatchModalItem(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dark-800 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmDispatch} className="space-y-4 pt-4">
              {/* Product Info Pill */}
              <div className="p-4 bg-slate-50 dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Mahsulot</span>
                  <span className="text-xs font-mono text-slate-400">#{dispatchModalItem.id}</span>
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">
                  {dispatchModalItem.product?.name}
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  <span>Ombordagi qoldiq: <b className="text-slate-900 dark:text-white">{stockText(dispatchModalItem.currentStock, dispatchModalItem.currentStockEstimate, dispatchModalItem.unit).text}</b></span>
                  <span>•</span>
                  <span>Talab qilingan: <b className="text-slate-900 dark:text-white">{formatQty(dispatchModalItem.quantity)} {formatUnit(dispatchModalItem.unit)}</b></span>
                </div>

                {/* Omborchi Izohi */}
                {(dispatchModalItem.warehouseNotes || (!dispatchModalItem.supplierId && dispatchModalItem.notes)) && (
                  <div className="mt-3 p-3 bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl text-xs">
                    <span className="text-slate-600 dark:text-slate-400 font-bold block mb-0.5">
                      📦 Omborchi izohi:
                    </span>
                    <p className="text-slate-800 dark:text-slate-200 font-medium italic">
                      "{dispatchModalItem.warehouseNotes || dispatchModalItem.notes}"
                    </p>
                  </div>
                )}
              </div>

              {/* 1. Supplier Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  {formatDual("Yetkazib Beruvchi (Ta'minotchi)", "Поставщик", "Supplier")} <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm font-semibold focus:outline-none focus:border-slate-500"
                >
                  <option value="" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">{formatDual("Ta'minotchini tanlang...", "Выберите поставщика...", "Select supplier...")}</option>
                  {uniqueSuppliers.map(sup => (
                    <option key={sup.id} value={sup.id} className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">
                      {sup.name} ({sup.category}) {sup.phone ? `· 📞 ${sup.phone}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Order Quantity */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  {formatDual("Tasdiqlangan Buyurtma Miqdori", "Количество заказа", "Order Quantity")} ({formatUnit(dispatchModalItem.unit || 'kg')}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={orderQuantity}
                  onChange={(e) => setOrderQuantity(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm font-mono font-bold focus:outline-none focus:border-slate-500"
                />
              </div>

              {/* 3. Delivery Date & Time Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Yetkazish Sanasi", "Дата доставки", "Delivery Date")} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Vaqt Oralig'i", "Время доставки", "Time Window")}
                  </label>
                  <select
                    value={deliveryTimeRange}
                    onChange={(e) => setDeliveryTimeRange(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-slate-500"
                  >
                    <option value="09:00 - 12:00" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">09:00 - 12:00 (Ertalab)</option>
                    <option value="12:00 - 15:00" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">12:00 - 15:00 (Tushdan keyin)</option>
                    <option value="15:00 - 18:00" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">15:00 - 18:00 (Kechga)</option>
                    <option value="Kun davomida" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">Kun davomida</option>
                  </select>
                </div>
              </div>

              {/* 4. Price & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Kelishilgan Narx (Ixtiyoriy)", "Договорная цена", "Agreed Price")} ({formatDual("so'm", "сум", "UZS")}/{formatUnit(dispatchModalItem.unit || 'kg')})
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Masalan: 12000"
                    value={agreedPrice}
                    onChange={(e) => setAgreedPrice(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Ta'minotchiga Izoh", "Примечание для поставщика", "Notes for Supplier")}
                  </label>
                  <input
                    type="text"
                    placeholder={formatDual("Masalan: 1-nav toza mahsulot jo'nating...", "Например: 1-сорт, чистая продукция...", "E.g. Grade 1 quality required...")}
                    value={supplyNotes}
                    onChange={(e) => setSupplyNotes(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              {/* Notification Notice */}
              <div className="p-3 bg-slate-50 dark:bg-dark-850 border border-slate-200 dark:border-dark-700 rounded-xl text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2.5">
                <Truck size={16} className="flex-shrink-0 text-slate-400" />
                <span>
                  {formatDual(
                    "Buyurtma tasdiqlangach, u tanlangan ta'minotchining shaxsiy kabinetida aks etadi.",
                    "После подтверждения заказ поступит в кабинет поставщика.",
                    "Order will appear in the supplier's cabinet upon confirmation."
                  )}
                </span>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-dark-700">
                <button
                  type="button"
                  onClick={() => setDispatchModalItem(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800 cursor-pointer"
                >
                  {formatDual("Bekor qilish", "Отмена", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submittingDispatch}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 font-bold text-xs shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  {submittingDispatch ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>{formatDual("Jo'natilmoqda...", "Отправка...", "Dispatching...")}</span>
                    </>
                  ) : (
                    <>
                      <Send size={14} />
                      <span>{formatDual("Ta'minotchiga Buyurtma Yuborish", "Отправить заказ", "Dispatch Order")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. MODAL: DIRECT ORDER FROM OUT-OF-STOCK LIST */}
      {directOrderItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm animate-enter overflow-y-auto"
          onClick={() => setDirectOrderItem(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-3xl shadow-2xl p-5 sm:p-6 my-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-dark-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 flex items-center justify-center text-slate-700 dark:text-slate-300">
                  <ShoppingCart size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatDual("Tugagan Mahsulotga Buyurtma Berish", "Заказ закончившегося сырья", "Order Depleted Stock")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatDual("Ta'minotchi portaliga to'g'ridan-to'g'ri buyurtma jo'natish", "Прямая отправка в кабинет поставщика", "Direct dispatch to supplier portal")}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDirectOrderItem(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dark-800 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmDirectOrder} className="space-y-4 pt-4">
              <div className="p-4 bg-slate-50 dark:bg-dark-850 rounded-2xl border border-slate-200 dark:border-dark-700">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Mahsulot</span>
                <div className="text-lg font-bold text-slate-900 dark:text-white">
                  {directOrderItem.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Joriy ombor qoldig'i: <b className="text-slate-900 dark:text-white">{stockText(directOrderItem.stock, directOrderItem.stockEstimate, directOrderItem.unit).text}</b>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  {formatDual("Yetkazib Beruvchi (Ta'minotchi)", "Поставщик", "Supplier")} <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm font-semibold focus:outline-none focus:border-slate-500"
                >
                  <option value="" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">{formatDual("Ta'minotchini tanlang...", "Выберите поставщика...", "Select supplier...")}</option>
                  {uniqueSuppliers.map(sup => (
                    <option key={sup.id} value={sup.id} className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">
                      {sup.name} ({sup.category}) {sup.phone ? `· 📞 ${sup.phone}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  {formatDual("Buyurtma Miqdori", "Количество", "Quantity")} ({formatUnit(directOrderItem.unit)}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={orderQuantity}
                  onChange={(e) => setOrderQuantity(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm font-mono font-bold focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Yetkazish Sanasi", "Дата доставки", "Delivery Date")} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Vaqt Oralig'i", "Время доставки", "Time Window")}
                  </label>
                  <select
                    value={deliveryTimeRange}
                    onChange={(e) => setDeliveryTimeRange(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-slate-500"
                  >
                    <option value="09:00 - 12:00" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">09:00 - 12:00 (Ertalab)</option>
                    <option value="12:00 - 15:00" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">12:00 - 15:00 (Tushdan keyin)</option>
                    <option value="15:00 - 18:00" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">15:00 - 18:00 (Kechga)</option>
                    <option value="Kun davomida" className="bg-white dark:bg-dark-800 text-slate-900 dark:text-white">Kun davomida</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Kelishilgan Narx (Ixtiyoriy)", "Договорная цена", "Agreed Price")} ({formatDual("so'm", "сум", "UZS")}/{formatUnit(directOrderItem.unit)})
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Masalan: 12000"
                    value={agreedPrice}
                    onChange={(e) => setAgreedPrice(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:border-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                    {formatDual("Ta'minotchiga Izoh", "Примечание", "Notes")}
                  </label>
                  <input
                    type="text"
                    placeholder={formatDual("Masalan: 1-nav toza mahsulot jo'nating...", "Например: 1-сорт, чистая продукция...", "E.g. Grade 1 quality required...")}
                    value={supplyNotes}
                    onChange={(e) => setSupplyNotes(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-300 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-dark-700">
                <button
                  type="button"
                  onClick={() => setDirectOrderItem(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800 cursor-pointer"
                >
                  {formatDual("Bekor qilish", "Отмена", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={directSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-50 text-white dark:text-slate-900 font-bold text-xs shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  {directSubmitting ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>{formatDual("Jo'natilmoqda...", "Отправка...", "Dispatching...")}</span>
                    </>
                  ) : (
                    <>
                      <Send size={14} />
                      <span>{formatDual("Ta'minotchiga Buyurtma Yuborish", "Отправить заказ", "Dispatch Order")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
