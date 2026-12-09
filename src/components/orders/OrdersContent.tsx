'use client'

import { useState, useEffect, useMemo } from 'react'
import PlanDraftOrders from './PlanDraftOrders'
import { createPortal } from 'react-dom'
import {
  Plus,
  Search,
  Calendar,
  Package,
  CheckCircle2,
  XCircle,
  Clock,
  ShoppingCart,
  Truck,
  AlertTriangle,
  ArrowRight,
  TrendingDown,
  Loader2,
  RefreshCw,
  Building2,
  SlidersHorizontal,
  FileCheck2,
  DollarSign,
  Layers,
  Sparkles,
  Link as LinkIcon,
  Phone,
  Info,
  MessageSquare
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { useInfiniteTable, InfiniteTableFooter } from '@/components/common/InfiniteTable'
import SupplierDebtsTable from '@/components/accounting/SupplierDebtsTable'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import PurchaseOrderModal from '@/components/receiving/PurchaseOrderModal'
import { getProductName } from '@/lib/productTranslation'

function getProductPriority(item: any): number {
  const name = (item.name || '').toLowerCase()
  const cat = (item.category || '').toLowerCase()

  if (name.includes('айсберг') || name.includes('айзберг') || name.includes('aysberg')) return 1
  if (name.includes('томат') || name.includes('помидор') || name.includes('pomidor')) return 2
  if (name.includes('огурц') || name.includes('бодринг') || name.includes('bodring')) return 3
  if (name.includes('лук') || name.includes('пиёз') || name.includes('piyoz')) return 4
  if (name.includes('капуст') || name.includes('карам') || name.includes('karam')) return 5
  if (name.includes('морков') || name.includes('сабзи') || name.includes('sabzi')) return 6
  if (name.includes('лимон') && !name.includes('кислот')) return 7
  if (name.includes('руккол') || name.includes('лолло') || name.includes('шпинат') || name.includes('укроп') || name.includes('петрушк') || name.includes('кинз') || name.includes('сельдерей')) return 8

  if (cat.includes('sabzavot') || cat.includes('oziq') || cat.includes('meva') || cat.includes('xomashyo')) return 10
  if (cat.includes('qadoq') || cat.includes('idish') || name.includes('короб') || name.includes('кароб') || name.includes('пакет') || name.includes('этикетк') || name.includes('яшик') || name.includes('стрич') || name.includes('падон')) return 50
  if (cat.includes('kimyo') || cat.includes('dezinfeksiya') || name.includes('хлор') || name.includes('кислота') || name.includes('гипохлорит') || name.includes('бензоат') || name.includes('сорбат')) return 70
  if (cat.includes('gigiyena') || cat.includes('xo\'jalik') || name.includes('перчатк') || name.includes('маска') || name.includes('шапка') || name.includes('бахил') || name.includes('бумага') || name.includes('салфетк') || name.includes('полотенц')) return 90

  return 100
}

export default function OrdersContent({ canOrder = false }: { canOrder?: boolean } = {}) {
  // Supply / director: the priced purchase order (ZK-…) that the Zavsklad receives; warehouse: a requisition
  const [showPurchaseModal, setShowPurchaseModal] = useState(false)
  const { lang, formatDual, formatUnit } = useLanguage()
  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState<'inventory' | 'orders' | 'debts'>('inventory')

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Data states
  const [metrics, setMetrics] = useState<any>({
    outOfStockCount: 0,
    lowStockCount: 0,
    sufficientCount: 0,
    orderNeededCount: 0,
    pendingOrdersCount: 0,
    todayDeliveriesCount: 0,
    delayedOrdersCount: 0,
    totalOrdersCount: 0
  })
  const [inventory, setInventory] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])

  // Filter states - Inventory
  const [stockSearch, setStockSearch] = useState('')
  const [stockFilter, setStockFilter] = useState<'ALL' | 'RED' | 'YELLOW' | 'GREEN'>('ALL')
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL')

  // Filter states - Orders
  const [orderSearch, setOrderSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'PENDING' | 'DELAYED' | 'DELIVERED' | 'CANCELLED' | 'TODAY'>('ALL')

  // Modals
  const [showOrderModal, setShowOrderModal] = useState(false)
  const [showReconcileModal, setShowReconcileModal] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<any>(null)

  // New Order Form
  const [form, setForm] = useState({
    productId: '',
    supplierId: '',
    supplierName: '',
    quantity: '',
    unit: 'kg',
    expectedDate: new Date().toISOString().split('T')[0],
    timeRange: '09:00 - 12:00',
    price: '',
    notes: ''
  })
  const [savingOrder, setSavingOrder] = useState(false)

  // Reconcile Form
  const [reconcileForm, setReconcileForm] = useState({
    deliveredQuantity: '',
    acceptedQuantity: '',
    rejectedQuantity: '',
    status: 'DELIVERED',
    notes: '',
    syncArrival: false,
    arrivalBatch: ''
  })
  const [savingReconcile, setSavingReconcile] = useState(false)
  const [matchedArrivalsList, setMatchedArrivalsList] = useState<any[]>([])
  const [loadingMatchedArrivals, setLoadingMatchedArrivals] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowOrderModal(false)
        setShowReconcileModal(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'debts' || tab === 'orders' || tab === 'inventory') {
      setActiveTab(tab)
    }
  }, [searchParams])

  async function loadData() {
    setLoading(true)
    try {
      const dashRes = await fetch('/api/supply/dashboard')

      if (dashRes.ok) {
        const dashData = await dashRes.json()
        const sortedInv = (dashData.inventory || []).sort((a: any, b: any) => {
          const pA = getProductPriority(a)
          const pB = getProductPriority(b)
          if (pA !== pB) return pA - pB
          return (b.totalArrivalKg || 0) - (a.totalArrivalKg || 0)
        })
        setMetrics(dashData.metrics || {})
        setInventory(sortedInv)
        setOrders(dashData.orders || [])
        setSuppliers(dashData.suppliers || [])
        setProducts(sortedInv)
      } else {
        const error = await dashRes.json().catch(() => null)
        throw new Error(error?.error || "Supply dashboard ma'lumotlarini yuklab bo'lmadi")
      }
    } catch (error: any) {
      if (error?.message) {
        toast.error(error.message)
        return
      }
      toast.error(formatDual("Ma'lumotlarni yuklashda xatolik yuz berdi", "Ошибка при загрузке данных", "Failed to load data"))
    } finally {
      setLoading(false)
    }
  }

  // a draft from the daily plan became an order: refresh the list below
  useEffect(() => {
    const onChange = () => {
      refreshData()
    }
    window.addEventListener('gp:orders-changed', onChange)
    return () => window.removeEventListener('gp:orders-changed', onChange)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function refreshData() {
    setRefreshing(true)
    try {
      const res = await fetch('/api/supply/dashboard?fresh=true')
      if (!res.ok) {
        const error = await res.json().catch(() => null)
        throw new Error(error?.error || "Supply dashboard ma'lumotlarini yangilab bo'lmadi")
      }
      const data = await res.json()
      const sortedInv = (data.inventory || []).sort((a: any, b: any) => {
        const pA = getProductPriority(a)
        const pB = getProductPriority(b)
        if (pA !== pB) return pA - pB
        return (b.totalArrivalKg || 0) - (a.totalArrivalKg || 0)
      })
      setMetrics(data.metrics || {})
      setInventory(sortedInv)
      setOrders(data.orders || [])
      setSuppliers(data.suppliers || [])
      setProducts(sortedInv)
      toast.success(formatDual("Ma'lumotlar yangilandi", "Данные обновлены", "Data refreshed"))
    } catch (error: any) {
      toast.error(error?.message || formatDual("Yangilashda xatolik", "Ошибка обновления", "Refresh error"))
    } finally {
      setRefreshing(false)
    }
  }

  // Quick action: Pre-fill Order Modal from Inventory Item
  function handleQuickOrder(item: any) {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = tomorrow.toISOString().split('T')[0]

    setForm({
      productId: item.id.toString(),
      supplierId: '',
      supplierName: '',
      // no norm entered: leave the amount for the user to fill in (no invented 1000)
      quantity: item.neededQuantity > 0 ? item.neededQuantity.toString() : item.minStockLevel > 0 ? String(item.minStockLevel) : '',
      unit: item.unit || 'kg',
      expectedDate: tomorrowStr,
      timeRange: '09:00 - 12:00',
      price: '',
      notes: `${formatDual("Ombor real qoldig'i", "Реальный остаток", "Real stock")}: ${item.totalQuantity} ${formatUnit(item.unit)}. ${formatDual("Minimal norma", "Мин. норма", "Min norm")}: ${item.minStockLevel} ${formatUnit(item.unit)}`
    })
    setShowOrderModal(true)
  }

  // Open Reconcile Modal
  async function handleOpenReconcile(order: any) {
    setSelectedOrder(order)
    setReconcileForm({
      deliveredQuantity: order.deliveredQuantity !== null ? order.deliveredQuantity.toString() : order.quantity.toString(),
      acceptedQuantity: order.acceptedQuantity !== null ? order.acceptedQuantity.toString() : order.quantity.toString(),
      rejectedQuantity: order.rejectedQuantity !== null ? order.rejectedQuantity.toString() : '0',
      status: order.status === 'PENDING' || order.status === 'DELAYED' ? 'DELIVERED' : order.status,
      notes: order.notes || '',
      syncArrival: false,
      arrivalBatch: `PRX-ORD-${order.id}`
    })

    setShowReconcileModal(true)

    // Load matched arrivals if available or fetch from match-arrivals API
    if (order.matchedArrivals && order.matchedArrivals.length > 0) {
      setMatchedArrivalsList(order.matchedArrivals)
    } else {
      setLoadingMatchedArrivals(true)
      try {
        const pName = order.productName || order.product?.name || ''
        const sName = order.supplierName || ''
        const res = await fetch(`/api/supply/match-arrivals?productName=${encodeURIComponent(pName)}&supplierName=${encodeURIComponent(sName)}`)
        if (res.ok) {
          const list = await res.json()
          setMatchedArrivalsList(list || [])
        }
      } catch (e) {
        console.warn('Failed to load matched arrivals:', e)
      } finally {
        setLoadingMatchedArrivals(false)
      }
    }
  }

  // Auto-fill from Matched ShopArrival
  function handleSelectMatchedArrival(arr: any) {
    setReconcileForm(prev => ({
      ...prev,
      deliveredQuantity: arr.quantity.toString(),
      acceptedQuantity: arr.quantity.toString(),
      rejectedQuantity: '0',
      notes: `${formatDual("Kirimdan olindi", "Сверено с приходом", "Synced from arrival")}: Partiya ${arr.batch || arr.id} (${arr.date}) - ${arr.supplier || "Ta'minotchi"}`,
      arrivalBatch: arr.batch || `PRX-${arr.id}`
    }))
    toast.success(formatDual("Kirim ma'lumotlari kiritildi!", "Данные прихода подставлены!", "Arrival data applied!"))
  }

  // Submit New Order
  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault()
    if (!form.productId || !form.quantity || !form.expectedDate) {
      toast.error(formatDual("Iltimos, barcha majburiy maydonlarni to'ldiring", "Пожалуйста, заполните все обязательные поля", "Please fill all required fields"))
      return
    }

    setSavingOrder(true)
    try {
      const selectedProd = products.find(p => p.id === parseInt(form.productId))

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: form.productId,
          supplierId: null,
          supplierName: null,
          quantity: form.quantity,
          unit: selectedProd?.unit || form.unit || 'kg',
          expectedDate: form.expectedDate,
          timeRange: form.timeRange,
          price: null,
          warehouseNotes: form.notes?.trim() || null,
          notes: null
        })
      })

      if (res.ok) {
        toast.success(formatDual("Talabnoma muvaffaqiyatli yaratildi va Ta'minot bo'limining «Ombordan qolmagan mahsulotlar» sahifasiga yuborildi!", "Заявка успешно создана и передана в отдел снабжения!", "Requisition created and sent to Supply!"))
        setShowOrderModal(false)
        setForm({
          productId: '',
          supplierId: '',
          supplierName: '',
          quantity: '',
          unit: 'kg',
          expectedDate: new Date().toISOString().split('T')[0],
          timeRange: '09:00 - 12:00',
          price: '',
          notes: ''
        })
        refreshData()
        setActiveTab('orders')
      } else {
        toast.error(formatDual("Buyurtma yaratishda xatolik yuz berdi", "Ошибка при создании заказа", "Error creating order"))
      }
    } catch {
      toast.error(formatDual("Tarmoq xatosi", "Ошибка сети", "Network error"))
    } finally {
      setSavingOrder(false)
    }
  }

  // Submit Reconcile
  async function handleSaveReconcile(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedOrder) return

    setSavingReconcile(true)
    try {
      const delivered = parseFloat(reconcileForm.deliveredQuantity) || 0
      const accepted = parseFloat(reconcileForm.acceptedQuantity) || 0
      const rejected = parseFloat(reconcileForm.rejectedQuantity) || 0

      const res = await fetch(`/api/orders/${selectedOrder.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deliveredQuantity: delivered,
          acceptedQuantity: accepted,
          rejectedQuantity: rejected,
          status: reconcileForm.status,
          notes: reconcileForm.notes,
          syncArrival: reconcileForm.syncArrival,
          arrivalBatch: reconcileForm.arrivalBatch,
          actualDeliveryTime: new Date().toISOString()
        })
      })

      if (res.ok) {
        toast.success(formatDual("Yetkazib berish natijasi saqlandi va solishtirildi", "Результат поставки сохранен и сверен", "Reconciliation saved successfully"))
        setShowReconcileModal(false)
        setSelectedOrder(null)
        refreshData()
      } else {
        const data = await res.json().catch(() => null)
        toast.error(data?.error || formatDual("Solishtirishni saqlashda xatolik", "Ошибка при сохранении сверки", "Error saving reconciliation"))
      }
    } catch {
      toast.error(formatDual("Tarmoq xatosi", "Ошибка сети", "Network error"))
    } finally {
      setSavingReconcile(false)
    }
  }

  // Cancel order
  async function handleCancelOrder(orderId: number) {
    if (!confirm(formatDual("Haqiqatan ham bu buyurtmani bekor qilmoqchimisiz?", "Вы действительно хотите отменить этот заказ?", "Are you sure you want to cancel this order?"))) return
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED' })
      })
      if (res.ok) {
        toast.success(formatDual("Buyurtma bekor qilindi", "Заказ отменен", "Order cancelled"))
        refreshData()
      }
    } catch {
      toast.error(formatDual("Xatolik yuz berdi", "Произошла ошибка", "An error occurred"))
    }
  }

  // Filtered Inventory
  const filteredInventory = useMemo(() => {
    const q = stockSearch.toLowerCase().trim()
    const filtered = inventory.filter(item => {
      const uzName = (item.nameUz || getProductName(item.name, 'uz')).toLowerCase()
      const matchesSearch = !q ||
        item.name?.toLowerCase().includes(q) ||
        uzName.includes(q) ||
        item.code?.toLowerCase().includes(q) ||
        (item.primarySupplier && item.primarySupplier.toLowerCase().includes(q))

      // Category filter
      let matchesCat = true
      if (categoryFilter !== 'ALL') {
        const cat = (item.category || '').toLowerCase()
        if (categoryFilter === 'RAW_MATERIAL') {
          matchesCat = cat.includes('xomashyo') || cat.includes('oziq') || cat.includes('sabzavot')
        } else if (categoryFilter === 'PACKAGING') {
          matchesCat = cat.includes('qadoq') || cat.includes('idish')
        } else if (categoryFilter === 'CHEMICALS') {
          matchesCat = cat.includes('kimyo') || cat.includes('dezinfeksiya')
        } else if (categoryFilter === 'OTHER') {
          matchesCat = !cat.includes('xomashyo') && !cat.includes('qadoq') && !cat.includes('kimyo')
        }
      }

      if (!matchesSearch || !matchesCat) return false

      if (stockFilter === 'RED') return item.status === 'red'
      if (stockFilter === 'YELLOW') return item.status === 'yellow'
      if (stockFilter === 'GREEN') return item.status === 'green'
      return true
    })

    // Sort so main/primary products appear first
    return filtered.sort((a, b) => {
      const pA = getProductPriority(a)
      const pB = getProductPriority(b)
      if (pA !== pB) return pA - pB
      return (b.totalArrivalKg || 0) - (a.totalArrivalKg || 0)
    })
  }, [inventory, stockSearch, stockFilter, categoryFilter])

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const matchesSearch = order.productName?.toLowerCase().includes(orderSearch.toLowerCase()) ||
        order.supplierName?.toLowerCase().includes(orderSearch.toLowerCase()) ||
        order.id.toString().includes(orderSearch)

      if (!matchesSearch) return false

      if (orderFilter === 'PENDING') return order.status === 'PENDING'
      if (orderFilter === 'TODAY') {
        const today = new Date().toISOString().split('T')[0]
        return order.status === 'PENDING' && (order.expectedDate && order.expectedDate.startsWith(today))
      }
      if (orderFilter === 'DELAYED') return order.status === 'DELAYED'
      if (orderFilter === 'DELIVERED') return order.status === 'DELIVERED'
      if (orderFilter === 'CANCELLED') return order.status === 'CANCELLED'
      return true
    })
  }, [orders, orderSearch, orderFilter])

  // Infinite Scroll & Pagination (10 per step)
  const inventoryPagination = useInfiniteTable(filteredInventory, 10, [stockSearch, stockFilter, categoryFilter])
  const ordersPagination = useInfiniteTable(filteredOrders, 10, [orderSearch, orderFilter])

  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-enter">
      <PlanDraftOrders />
      {/* Header Banner - Dual theme adaptive */}
      <div className="relative overflow-hidden bg-white dark:bg-dark-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="px-3 py-1 text-xs font-semibold rounded-full bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
              {formatDual("Ta'minot & Ombor Zanjiri", "Цепочка поставок и склад", "Supply & Warehouse Chain")}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Sparkles size={13} className="text-slate-400" />
              {formatDual("Haqiqiy Kirim & Qoldiq Balansi", "Реальный приход & остатки", "Real Inflow & Balance")}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Truck className="text-slate-700 dark:text-slate-300" size={26} />
            <span>{formatDual("Ta'minot va Buyurtmalar Markazi", "Центр снабжения и заказов", "Supply & Purchase Orders Center")}</span>
          </h1>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          <button
            onClick={refreshData}
            disabled={refreshing}
            className="p-2.5 rounded-2xl bg-slate-100 dark:bg-dark-800 hover:bg-slate-200 dark:hover:bg-dark-750 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700 transition-all shadow-xs active:scale-95"
            title={formatDual("Yangilash", "Обновить", "Refresh")}
          >
            <RefreshCw size={17} className={refreshing ? 'animate-spin text-blue-500' : ''} />
          </button>

          <button
            onClick={() => {
              if (canOrder) {
                setShowPurchaseModal(true)
                return
              }
              const tomorrow = new Date()
              tomorrow.setDate(tomorrow.getDate() + 1)
              setForm({
                productId: '',
                supplierId: '',
                supplierName: '',
                quantity: '',
                unit: 'kg',
                expectedDate: tomorrow.toISOString().split('T')[0],
                timeRange: '09:00 - 12:00',
                price: '',
                notes: ''
              })
              setShowOrderModal(true)
            }}
            className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition-all active:scale-95"
          >
            <Plus size={17} />
            <span>{formatDual("+ Yangi Xarid Buyurtmasi", "+ Новый заказ закупа", "+ New Purchase Order")}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards: 7 Key Indicators - Refined Professional Corporate Palette */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {/* 1. Out of stock */}
        <div 
          onClick={() => { setActiveTab('inventory'); setStockFilter('RED'); }}
          className={`p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border shadow-xs ${
            stockFilter === 'RED' && activeTab === 'inventory'
              ? 'border-slate-400 dark:border-slate-500 ring-1 ring-slate-400/50 bg-slate-50 dark:bg-dark-850'
              : 'border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{formatDual("Tugagan", "Закончилось", "Out of Stock")}</span>
            <span className="w-2 h-2 rounded-full bg-rose-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.outOfStockCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{formatDual("0 yoki kritik", "0 или критично", "0 or critical")}</div>
        </div>

        {/* 2. Low stock */}
        <div 
          onClick={() => { setActiveTab('inventory'); setStockFilter('YELLOW'); }}
          className={`p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border shadow-xs ${
            stockFilter === 'YELLOW' && activeTab === 'inventory'
              ? 'border-slate-400 dark:border-slate-500 ring-1 ring-slate-400/50 bg-slate-50 dark:bg-dark-850'
              : 'border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{formatDual("Kamaygan", "Мало", "Low Stock")}</span>
            <span className="w-2 h-2 rounded-full bg-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.lowStockCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">&lt; {formatDual("Me'yor", "Норма", "Norm")}</div>
        </div>

        {/* 3. Sufficient */}
        <div 
          onClick={() => { setActiveTab('inventory'); setStockFilter('GREEN'); }}
          className={`p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border shadow-xs ${
            stockFilter === 'GREEN' && activeTab === 'inventory'
              ? 'border-slate-400 dark:border-slate-500 ring-1 ring-slate-400/50 bg-slate-50 dark:bg-dark-850'
              : 'border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{formatDual("Yetarli", "В норме", "Sufficient")}</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.sufficientCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">&gt;= {formatDual("Yetarli zaxira", "Достаточно", "In stock")}</div>
        </div>

        {/* 4. Order Needed */}
        <div 
          onClick={() => { setActiveTab('inventory'); setStockFilter('RED'); }}
          className="p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 shadow-xs hover:border-slate-300 dark:hover:border-dark-700"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{formatDual("Ehtiyoj", "Потребность", "Needed")}</span>
            <ShoppingCart size={14} className="text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.orderNeededCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{formatDual("Buyurtma kerak", "Нужен заказ", "Order needed")}</div>
        </div>

        {/* 5. Pending orders */}
        <div 
          onClick={() => { setActiveTab('orders'); setOrderFilter('PENDING'); }}
          className={`p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border shadow-xs ${
            orderFilter === 'PENDING' && activeTab === 'orders'
              ? 'border-slate-400 dark:border-slate-500 ring-1 ring-slate-400/50 bg-slate-50 dark:bg-dark-850'
              : 'border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{formatDual("Kutilmoqda", "Ожидается", "Pending")}</span>
            <Clock size={14} className="text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.pendingOrdersCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{formatDual("Faol buyurtma", "Активный заказ", "Active orders")}</div>
        </div>

        {/* 6. Today deliveries */}
        <div 
          onClick={() => { setActiveTab('orders'); setOrderFilter('TODAY'); }}
          className={`p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border shadow-xs ${
            orderFilter === 'TODAY' && activeTab === 'orders'
              ? 'border-slate-400 dark:border-slate-500 ring-1 ring-slate-400/50 bg-slate-50 dark:bg-dark-850'
              : 'border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{formatDual("Bugun", "Сегодня", "Today")}</span>
            <Truck size={14} className="text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.todayDeliveriesCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{formatDual("Kelishi kerak", "Ожидается привоз", "Expected today")}</div>
        </div>

        {/* 7. Delayed orders */}
        <div 
          onClick={() => { setActiveTab('orders'); setOrderFilter('DELAYED'); }}
          className={`p-4 rounded-2xl cursor-pointer transition-all bg-white dark:bg-dark-900 border shadow-xs ${
            orderFilter === 'DELAYED' && activeTab === 'orders'
              ? 'border-slate-400 dark:border-slate-500 ring-1 ring-slate-400/50 bg-slate-50 dark:bg-dark-850'
              : 'border-slate-200 dark:border-dark-750 hover:border-slate-300 dark:hover:border-dark-700'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{formatDual("Kechikkan", "Просрочено", "Delayed")}</span>
            <AlertTriangle size={14} className="text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.delayedOrdersCount || 0}</div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{formatDual("Yetkazilmadi", "Не доставлено", "Not delivered")}</div>
        </div>
      </div>

      {/* Tabs Navigation - Restrained Modern Look */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-dark-750 pb-3">
        <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-dark-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-dark-700/80 shadow-xs">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'inventory'
                ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-dark-750'
            }`}
          >
            <Package size={15} />
            <span>{formatDual("Ombor Qoldiqlari & Xarid Signallari", "Остатки на складе & Сигналы закупа", "Stock & Reorder Signals")}</span>
            {metrics.orderNeededCount > 0 && (
              <span className="px-2 py-0.5 text-[11px] bg-slate-700 dark:bg-dark-600 text-slate-200 rounded-full font-bold">
                {metrics.orderNeededCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'orders'
                ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-dark-750'
            }`}
          >
            <Truck size={15} />
            <span>{formatDual("Xarid Buyurtmalari & Kirim Solishtiruvi", "Заказы закупа & Сверка с приходом", "Orders & Arrival Reconciliation")}</span>
            <span className="px-2 py-0.5 text-[11px] rounded-full font-bold bg-slate-200 dark:bg-dark-700 text-slate-700 dark:text-slate-300">
              {orders.length}
            </span>
          </button>
        </div>
      </div>
      {/* ========================================================================= */}
      {/* TAB 1: Real-time Sklad Qoldiqlari & Xarid Signallari */}
      {/* ========================================================================= */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-white dark:bg-dark-900 p-4 rounded-2xl border border-slate-200 dark:border-dark-750 shadow-xs">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder={formatDual("Mahsulot nomi, kodi yoki ta'minotchi bo'yicha qidirish...", "Поиск по названию товара, коду или поставщику...", "Search by product, code or supplier...")}
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              <button
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3 py-1.5 text-xs rounded-xl font-semibold whitespace-nowrap transition-all ${
                  categoryFilter === 'ALL' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800'
                }`}
              >
                {formatDual("Barcha toifalar", "Все категории", "All")}
              </button>
              <button
                onClick={() => setCategoryFilter('RAW_MATERIAL')}
                className={`px-3 py-1.5 text-xs rounded-xl font-semibold whitespace-nowrap transition-all ${
                  categoryFilter === 'RAW_MATERIAL' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800'
                }`}
              >
                {formatDual("Xomashyo", "Сырьё", "Raw Materials")}
              </button>
              <button
                onClick={() => setCategoryFilter('PACKAGING')}
                className={`px-3 py-1.5 text-xs rounded-xl font-semibold whitespace-nowrap transition-all ${
                  categoryFilter === 'PACKAGING' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800'
                }`}
              >
                {formatDual("Qadoqlash", "Упаковка", "Packaging")}
              </button>
              <button
                onClick={() => setCategoryFilter('CHEMICALS')}
                className={`px-3 py-1.5 text-xs rounded-xl font-semibold whitespace-nowrap transition-all ${
                  categoryFilter === 'CHEMICALS' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800'
                }`}
              >
                {formatDual("Kimyo", "Химия", "Chemicals")}
              </button>
            </div>

            {/* Svetofor Status Filter */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-dark-800 p-1 rounded-xl border border-slate-200 dark:border-dark-700 shrink-0">
              <button
                onClick={() => setStockFilter('ALL')}
                className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all ${
                  stockFilter === 'ALL' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {formatDual("Barchasi", "Все", "All")}
              </button>
              <button
                onClick={() => setStockFilter('RED')}
                className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all flex items-center gap-1 ${
                  stockFilter === 'RED' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>{formatDual("Tugagan", "Критично", "Out")}</span>
              </button>
              <button
                onClick={() => setStockFilter('YELLOW')}
                className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all flex items-center gap-1 ${
                  stockFilter === 'YELLOW' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>{formatDual("Kam", "Мало", "Low")}</span>
              </button>
              <button
                onClick={() => setStockFilter('GREEN')}
                className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all flex items-center gap-1 ${
                  stockFilter === 'GREEN' ? 'bg-slate-900 text-white dark:bg-dark-700 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>{formatDual("Yetarli", "В норме", "Norm")}</span>
              </button>
            </div>
          </div>

          {/* Loading or Empty */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-500 dark:text-slate-400 bg-white dark:bg-dark-900/60 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-xs">
              <Loader2 className="animate-spin text-blue-500 mb-3" size={32} />
              <p className="font-semibold text-sm">{formatDual("Ombor real qoldiqlari tahlil qilinmoqda...", "Анализ реальных остатков на складе...", "Analyzing real stock balances...")}</p>
            </div>
          ) : filteredInventory.length === 0 ? (
            <div className="text-center py-16 text-slate-500 bg-white dark:bg-dark-900/60 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-xs">
              <Package size={40} className="mx-auto mb-3 text-slate-400 dark:text-slate-600" />
              <p className="font-semibold">{formatDual("Hech qanday mahsulot topilmadi", "Товары не найдены", "No products found")}</p>
            </div>
          ) : (
            <>
              {/* 📱 MOBILE VIEW: Touch Cards */}
              <div className="block sm:hidden space-y-3">
                {inventoryPagination.displayedItems.map((item) => {
                  const stockPct = item.minStockLevel > 0 
                    ? Math.min(100, Math.round((item.totalQuantity / item.minStockLevel) * 100))
                    : (item.totalQuantity > 0 ? 100 : 0)

                  return (
                    <div 
                      key={item.id}
                      className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4 shadow-xs space-y-3"
                    >
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                              {formatDual(item.nameUz || getProductName(item.name, 'uz'), item.name, item.nameEn || getProductName(item.name, 'en'))}
                            </h4>
                          </div>
                          {item.code && (
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-dark-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-dark-700 whitespace-nowrap">
                                {item.code}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Status Badge */}
                        <div>
                          {item.status === 'red' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              {formatDual("Tugagan", "Критично", "Out")}
                            </span>
                          )}
                          {item.status === 'yellow' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              {formatDual("Kamaygan", "Мало", "Low")}
                            </span>
                          )}
                          {item.status === 'green' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              {formatDual("Yetarli", "В норме", "Norm")}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Stock metrics */}
                      <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-dark-800/80 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700/60 text-xs">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 text-[10px] block">{formatDual("Ombor Qoldig'i:", "Остаток на складе:", "Warehouse stock:")}</span>
                          <span className="text-base font-extrabold text-slate-900 dark:text-white font-mono">
                            {item.totalQuantity.toLocaleString()} {formatUnit(item.unit)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 text-[10px] block">{formatDual("Minimal norma:", "Мин. норма:", "Min norm:")}</span>
                          <span className="text-sm font-bold text-slate-700 dark:text-slate-300 font-mono">
                            {item.minStockLevel > 0 ? `${item.minStockLevel.toLocaleString()} ${formatUnit(item.unit)}` : '-'}
                          </span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                          <span>{formatDual("Zaxira ta'minlanganligi", "Обеспеченность запасом", "Reserve ratio")}</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{stockPct}%</span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-dark-800 h-2 rounded-full overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-500 ${
                              stockPct >= 100 ? 'bg-emerald-500' :
                              stockPct >= 50 ? 'bg-amber-500' : 'bg-red-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(5, stockPct))}%` }}
                          />
                        </div>
                      </div>

                      {/* Needed quantity & primary supplier */}
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-dark-750">
                        <div>
                          {item.neededQuantity > 0 ? (
                            <span className="text-red-700 dark:text-red-300 font-bold bg-red-50 dark:bg-red-500/10 px-2 py-0.5 rounded text-[11px] border border-red-200 dark:border-red-500/20">
                              +{item.neededQuantity.toLocaleString()} {formatUnit(item.unit)} {formatDual("kerak", "нужно", "needed")}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 text-[11px]">{formatDual("Yetarli zaxira", "Запас в норме", "Sufficient")}</span>
                          )}
                          {item.primarySupplier && (
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-1 truncate max-w-[170px]">
                              🚚 {item.primarySupplier}
                            </div>
                          )}
                        </div>

                        <button
                          onClick={() => handleQuickOrder(item)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/25 transition-all active:scale-95"
                        >
                          <ShoppingCart size={13} />
                          <span>{formatDual("Buyurtma", "Заказать", "Order")}</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* 🖥️ DESKTOP VIEW: Table */}
              <div className="hidden sm:block overflow-hidden border border-slate-200 dark:border-dark-750 bg-white dark:bg-dark-900 rounded-3xl shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/90 border-b border-slate-200 dark:border-dark-750 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        <th className="py-4 px-4 whitespace-nowrap">{formatDual("Mahsulot / Xomashyo", "Товар / Сырье", "Product")}</th>
                        <th className="py-4 px-4 text-center whitespace-nowrap">{formatDual("Ombor Qoldig'i", "Остаток на складе", "Warehouse Stock")}</th>
                        <th className="py-4 px-4 text-center whitespace-nowrap">{formatDual("Minimal Norma", "Мин. остаток", "Min Stock")}</th>
                        <th className="py-4 px-4 text-center whitespace-nowrap">{formatDual("Holat (Svetofor)", "Статус", "Status")}</th>
                        <th className="py-4 px-4 text-center whitespace-nowrap">{formatDual("Xarid Ehtiyoji", "Потребность закупа", "Needed")}</th>
                        <th className="py-4 px-4 whitespace-nowrap">{formatDual("Asosiy Ta'minotchi", "Основной поставщик", "Primary Supplier")}</th>
                        <th className="py-4 px-4 text-right whitespace-nowrap">{formatDual("Amal", "Действие", "Action")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750/70 text-sm">
                      {inventoryPagination.displayedItems.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-dark-800/40 transition-colors">
                          <td className="py-4 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-2 h-2 rounded-full shrink-0 ${
                                item.status === 'red' ? 'bg-rose-500' :
                                item.status === 'yellow' ? 'bg-amber-500' : 'bg-emerald-500'
                              }`} />
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white block whitespace-nowrap">
                                  {formatDual(item.nameUz || getProductName(item.name, 'uz'), item.name, item.nameEn || getProductName(item.name, 'en'))}
                                </span>
                                {item.code && (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono whitespace-nowrap">
                                    {item.code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4 text-center font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {item.totalQuantity.toLocaleString()} {formatUnit(item.unit)}
                            </span>
                          </td>

                          <td className="py-4 px-4 text-center font-mono text-slate-600 dark:text-slate-400 text-xs font-semibold whitespace-nowrap">
                            {item.minStockLevel > 0 ? `${item.minStockLevel.toLocaleString()} ${formatUnit(item.unit)}` : '-'}
                          </td>

                          <td className="py-4 px-4 text-center whitespace-nowrap">
                            {item.status === 'red' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> {formatDual("Tugagan", "Критично", "Out")}
                              </span>
                            )}
                            {item.status === 'yellow' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> {formatDual("Kamaygan", "Мало", "Low")}
                              </span>
                            )}
                            {item.status === 'green' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-dark-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> {formatDual("Yetarli", "В норме", "Norm")}
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-center font-mono font-bold whitespace-nowrap">
                            {item.neededQuantity > 0 ? (
                              <span className="text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 px-2.5 py-1 rounded-lg text-xs font-mono font-bold whitespace-nowrap">
                                +{item.neededQuantity.toLocaleString()} {formatUnit(item.unit)}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500 text-xs">-</span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {item.primarySupplier ? (
                              <div className="flex items-center gap-1.5 truncate max-w-[180px] font-medium whitespace-nowrap">
                                <Building2 size={13} className="text-slate-400 shrink-0" />
                                <span className="truncate">{item.primarySupplier}</span>
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500 italic whitespace-nowrap">{formatDual("Aniqlanmagan", "Не указан", "None")}</span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => handleQuickOrder(item)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-all active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                              <ShoppingCart size={14} />
                              <span>{formatDual("Buyurtma Berish", "Заказать", "Order")}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 10 tadan yuklash & Butun jadvalni ko'rish footeri */}
              <InfiniteTableFooter
                currentCount={inventoryPagination.visibleCount}
                totalCount={inventoryPagination.totalCount}
                hasMore={inventoryPagination.hasMore}
                showAll={inventoryPagination.showAll}
                onLoadMore={inventoryPagination.loadMore}
                onToggleShowAll={inventoryPagination.toggleShowAll}
                sentinelRef={inventoryPagination.sentinelRef}
                pageSize={10}
                itemName={{ uz: 'mahsulot', ru: 'товаров', en: 'products' }}
              />
            </>
          )}
        </div>
      )}
      {/* ========================================================================= */}
      {/* TAB 2: Xarid Buyurtmalari & Kirim Solishtiruvi (Reconciliation) */}
      {/* ========================================================================= */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white dark:bg-dark-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-dark-750 shadow-xs">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder={formatDual("Mahsulot, ta'minotchi yoki buyurtma ID bo'yicha qidirish...", "Поиск по товару, поставщику или номеру заказа...", "Search by product, supplier or order ID...")}
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              <div className="flex bg-slate-100 dark:bg-dark-800 p-1 rounded-xl border border-slate-200 dark:border-dark-700 overflow-x-auto max-w-full">
                <button
                  onClick={() => setOrderFilter('ALL')}
                  className={`px-3 py-1 text-xs rounded-lg font-bold whitespace-nowrap shrink-0 transition-all ${
                    orderFilter === 'ALL' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {formatDual("Barchasi", "Все", "All")}
                </button>
                <button
                  onClick={() => setOrderFilter('PENDING')}
                  className={`px-3 py-1 text-xs rounded-lg font-bold whitespace-nowrap shrink-0 transition-all ${
                    orderFilter === 'PENDING' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ⏳ {formatDual("Kutilmoqda", "Ожидается", "Pending")}
                </button>
                <button
                  onClick={() => setOrderFilter('TODAY')}
                  className={`px-3 py-1 text-xs rounded-lg font-bold whitespace-nowrap shrink-0 transition-all ${
                    orderFilter === 'TODAY' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  🚚 {formatDual("Bugun", "Сегодня", "Today")}
                </button>
                <button
                  onClick={() => setOrderFilter('DELAYED')}
                  className={`px-3 py-1 text-xs rounded-lg font-bold whitespace-nowrap shrink-0 transition-all ${
                    orderFilter === 'DELAYED' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  🔴 {formatDual("Kechikkan", "Просрочено", "Delayed")}
                </button>
                <button
                  onClick={() => setOrderFilter('DELIVERED')}
                  className={`px-3 py-1 text-xs rounded-lg font-bold whitespace-nowrap shrink-0 transition-all ${
                    orderFilter === 'DELIVERED' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  🟢 {formatDual("Yetkazildi", "Доставлено", "Delivered")}
                </button>
                <button
                  onClick={() => setOrderFilter('CANCELLED')}
                  className={`px-3 py-1 text-xs rounded-lg font-bold whitespace-nowrap shrink-0 transition-all ${
                    orderFilter === 'CANCELLED' ? 'bg-slate-700 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {formatDual("Bekor qilingan", "Отменено", "Cancelled")}
                </button>
              </div>
            </div>
          </div>

          {/* Orders Loading / Empty */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-500 dark:text-slate-400 bg-white dark:bg-dark-900/60 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-xs">
              <Loader2 className="animate-spin text-blue-500 mb-3" size={32} />
              <p className="font-semibold text-sm">{formatDual("Xarid buyurtmalari yuklanmoqda...", "Загрузка заказов...", "Loading orders...")}</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="text-center py-16 text-slate-500 bg-white dark:bg-dark-900/60 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-xs">
              <Truck size={40} className="mx-auto mb-3 text-slate-400 dark:text-slate-600" />
              <p className="font-semibold">{formatDual("Hech qanday buyurtma topilmadi", "Заказов не найдено", "No orders found")}</p>
            </div>
          ) : (
            <>
              {/* 📱 MOBILE VIEW: Order Touch Cards */}
              <div className="block sm:hidden space-y-3">
                {ordersPagination.displayedItems.map((order) => {
                  const hasShortage = order.shortageQuantity !== null && order.shortageQuantity > 0

                  return (
                    <div 
                      key={order.id}
                      className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl p-4 shadow-xs space-y-3"
                    >
                      {/* Top bar: ID and Status */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-blue-700 dark:text-blue-400 text-xs bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-500/20">
                            #{order.id}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        <div>
                          {order.status === 'PENDING' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                              ⏳ {formatDual("Kutilmoqda", "Ожидается", "Pending")}
                            </span>
                          )}
                          {order.status === 'DELAYED' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                              🔴 {formatDual("Kechikkan", "Просрочено", "Delayed")}
                            </span>
                          )}
                          {order.status === 'DELIVERED' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                              🟢 {formatDual("Yetkazildi", "Доставлено", "Delivered")}
                            </span>
                          )}
                          {order.status === 'CANCELLED' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400">
                              {formatDual("Bekor qilingan", "Отменено", "Cancelled")}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Product & Supplier */}
                      <div>
                        <h4 className="font-extrabold text-slate-900 dark:text-white text-base">{order.productName}</h4>
                        {order.warehouseNotes && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5 line-clamp-1" title={order.warehouseNotes}>
                            📦 {order.warehouseNotes}
                          </div>
                        )}
                        <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-0.5">
                          <Building2 size={13} className="text-blue-500 shrink-0" />
                          <span className="font-semibold">
                            {order.supplierName || (
                              <span className="text-amber-500 font-normal italic">
                                {formatDual("Ta'minot ko'rib chiqmoqda", "Ожидает назначения", "Pending Supply")}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Quantities summary */}
                      <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-dark-800/80 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700/60 text-xs font-mono">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 text-[10px] block font-sans">{formatDual("Buyurtma qilingan:", "Заказано:", "Ordered:")}</span>
                          <span className="font-extrabold text-slate-900 dark:text-white text-sm">
                            {order.quantity.toLocaleString()} {formatUnit(order.unit)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 text-[10px] block font-sans">{formatDual("Kelgan miqdor:", "Привезено:", "Delivered:")}</span>
                          <span className={`font-bold text-sm ${order.deliveredQuantity !== null ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                            {order.deliveredQuantity !== null ? `${order.deliveredQuantity.toLocaleString()} ${formatUnit(order.unit)}` : '-'}
                          </span>
                        </div>
                      </div>

                      {/* Shortage or defect alert */}
                      {hasShortage && (
                        <div className="flex items-center justify-between text-xs p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 font-medium">
                          <span>{formatDual("Kamomad / Yetishmagan:", "Недостача:", "Shortage:")}</span>
                          <span className="font-bold font-mono">-{order.shortageQuantity} {formatUnit(order.unit)}</span>
                        </div>
                      )}

                      {/* Delivery target time */}
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                        <span>{formatDual("Kutilayotgan muddat:", "Срок поставки:", "Expected:")}</span>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{order.expectedDateStr} ({order.timeRange})</span>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-dark-750">
                        {order.supplierId && (
                          <a
                            href={`/chat?supplierId=${order.supplierId}`}
                            className="p-2 rounded-xl text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200 dark:border-blue-500/30 transition-colors"
                            title={formatDual("Ta'minotchi bilan chat", "Чат с поставщиком", "Chat with supplier")}
                          >
                            <MessageSquare size={16} />
                          </a>
                        )}
                        <button
                          onClick={() => handleOpenReconcile(order)}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/25 transition-all"
                        >
                          <FileCheck2 size={14} />
                          <span>{formatDual("Kirim bilan solishtirish", "Сверить с приходом", "Reconcile")}</span>
                        </button>
                        {order.status === 'PENDING' && (
                          <button
                            onClick={() => handleCancelOrder(order.id)}
                            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-dark-800 transition-colors"
                            title={formatDual("Bekor qilish", "Отменить", "Cancel")}
                          >
                            <XCircle size={18} />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* 🖥️ DESKTOP VIEW: Table */}
              <div className="hidden sm:block overflow-hidden border border-slate-200 dark:border-dark-750 bg-white dark:bg-dark-900 rounded-3xl shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-dark-800/90 border-b border-slate-200 dark:border-dark-750 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        <th className="py-4 px-4">{formatDual("Buyurtma & Kelish Sanasi", "Заказ & Дата", "Order & Date")}</th>
                        <th className="py-4 px-4">{formatDual("Mahsulot", "Товар / Сырье", "Product")}</th>
                        <th className="py-4 px-4">{formatDual("Yetkazib Beruvchi", "Поставщик", "Supplier")}</th>
                        <th className="py-4 px-4 text-center">{formatDual("Buyurtma", "Заказ", "Ordered")}</th>
                        <th className="py-4 px-4 text-center">{formatDual("Kelgan", "Привезено", "Delivered")}</th>
                        <th className="py-4 px-4 text-center">{formatDual("Qabul Qilingan", "Принято", "Accepted")}</th>
                        <th className="py-4 px-4 text-center">{formatDual("Farq / Kamomad", "Разница", "Diff")}</th>
                        <th className="py-4 px-4 text-center">{formatDual("Holat", "Статус", "Status")}</th>
                        <th className="py-4 px-4 text-right">{formatDual("Solishtirish / Amal", "Сверка", "Action")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-dark-750/70 text-sm">
                      {ordersPagination.displayedItems.map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/80 dark:hover:bg-dark-800/40 transition-colors">
                          <td className="py-4 px-4 font-mono text-xs">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-extrabold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-500/20">
                                #{order.id}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 text-[10px]">
                                {new Date(order.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="text-slate-700 dark:text-slate-300 flex items-center gap-1 font-bold">
                              <Calendar size={12} className="text-amber-500" />
                              <span>{order.expectedDateStr}</span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">({order.timeRange})</span>
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block whitespace-nowrap">
                              {formatDual(getProductName(order.productName, 'uz'), order.productName, getProductName(order.productName, 'en'))}
                            </span>
                            {order.warehouseNotes && (
                              <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5 max-w-[220px] truncate" title={order.warehouseNotes}>
                                📦 {order.warehouseNotes}
                              </div>
                            )}
                          </td>

                          <td className="py-4 px-4 text-xs">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                              <Building2 size={14} className="text-blue-500 shrink-0" />
                              {order.supplierId ? (
                                <a
                                  href={`/suppliers/${order.supplierId}`}
                                  className="truncate max-w-[170px] hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline transition-colors"
                                  title={formatDual("Ta'minotchi sahifasini ochish", "Открыть страницу поставщика", "Open supplier page")}
                                >
                                  {order.supplierName}
                                </a>
                              ) : (
                                <span className="truncate max-w-[170px]">
                                  {order.supplierName || (
                                    <span className="text-amber-500 font-normal italic">
                                      {formatDual("Ta'minot ko'rib chiqmoqda", "Ожидает назначения", "Pending Supply")}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>
                            {order.price && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono block mt-0.5 font-bold">
                                {order.price.toLocaleString()} {formatDual("so'm", "сум", "UZS")} / {formatUnit(order.unit)}
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-center font-mono font-bold text-slate-900 dark:text-white">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-dark-800 border border-slate-200 dark:border-dark-700">
                              {order.quantity.toLocaleString()} {formatUnit(order.unit)}
                            </span>
                          </td>

                          <td className="py-4 px-4 text-center font-mono font-bold">
                            {order.deliveredQuantity !== null ? (
                              <span className="text-slate-800 dark:text-slate-200">
                                {order.deliveredQuantity.toLocaleString()} {formatUnit(order.unit)}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">-</span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-center font-mono font-bold">
                            {order.acceptedQuantity !== null ? (
                              <span className="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/20">
                                {order.acceptedQuantity.toLocaleString()} {formatUnit(order.unit)}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">-</span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-center font-mono font-bold text-xs">
                            {order.shortageQuantity !== null ? (
                              order.shortageQuantity > 0 ? (
                                <span className="text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-500/20 font-bold">
                                  -{order.shortageQuantity} {formatUnit(order.unit)}
                                </span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">0</span>
                              )
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">-</span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-center">
                            {order.status === 'PENDING' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                                ⏳ {formatDual("Kutilmoqda", "Ожидается", "Pending")}
                              </span>
                            )}
                            {order.status === 'DELAYED' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                                🔴 {formatDual("Kechikkan", "Просрочено", "Delayed")}
                              </span>
                            )}
                            {order.status === 'DELIVERED' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                                🟢 {formatDual("Yetkazildi", "Доставлено", "Delivered")}
                              </span>
                            )}
                            {order.status === 'CANCELLED' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400">
                                {formatDual("Bekor qilingan", "Отменено", "Cancelled")}
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {order.supplierId && (
                                <a
                                  href={`/chat?supplierId=${order.supplierId}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 transition-all shadow-xs active:scale-95"
                                  title={formatDual("Ta'minotchi bilan chat", "Чат с поставщиком", "Chat with supplier")}
                                >
                                  <MessageSquare size={13} />
                                  <span>{formatDual("Chat", "Чат", "Chat")}</span>
                                </a>
                              )}
                              <button
                                onClick={() => handleOpenReconcile(order)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/25 transition-all active:scale-95"
                              >
                                <FileCheck2 size={14} />
                                <span>{formatDual("Solishtirish", "Сверить", "Reconcile")}</span>
                              </button>
                              {order.status === 'PENDING' && (
                                <button
                                  onClick={() => handleCancelOrder(order.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-dark-800 transition-colors"
                                  title={formatDual("Bekor qilish", "Отменить", "Cancel")}
                                >
                                  <XCircle size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Infinite table footer */}
              <InfiniteTableFooter
                currentCount={ordersPagination.visibleCount}
                totalCount={ordersPagination.totalCount}
                hasMore={ordersPagination.hasMore}
                showAll={ordersPagination.showAll}
                onLoadMore={ordersPagination.loadMore}
                onToggleShowAll={ordersPagination.toggleShowAll}
                sentinelRef={ordersPagination.sentinelRef}
                pageSize={10}
                itemName={{ uz: 'buyurtma', ru: 'заказов', en: 'orders' }}
              />
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: Ta'minotchi Qarzdorligi (Buxgalteriya Rasmiy Balansi) */}
      {/* ========================================================================= */}
      {activeTab === 'debts' && (
        <SupplierDebtsTable isProcurementView={true} />
      )}

      {/* ========================================================================= */}
      {showPurchaseModal && (
        <PurchaseOrderModal
          onClose={() => setShowPurchaseModal(false)}
          onDone={() => {
            setShowPurchaseModal(false)
            refreshData()
            setActiveTab('orders')
          }}
        />
      )}

      {/* MODAL 1: Yangi Buyurtma (Zayavka) Yaratish */}
      {/* ========================================================================= */}
      {showOrderModal && mounted && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setShowOrderModal(false)}
        >
          <div 
            className="w-full max-w-xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl shadow-2xl p-4 sm:p-6 overflow-hidden max-h-[90vh] overflow-y-auto animate-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-dark-750">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-sm">
                  <ShoppingCart size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {formatDual("Yangi Xomashyo Buyurtmasi (Ombor Talabnomasi)", "Новая заявка на сырье (Со склада)", "New Material Requisition")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatDual("Ta'minot bo'limiga buyurtma yuborish. Ta'minotchi va narxni Ta'minot bo'limi belgilaydi.", "Заявка в отдел снабжения. Поставщика и цену определяет снабжение.", "Order sent to Supply Department. Supply assigns supplier and price.")}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowOrderModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dark-800 transition-colors"
              >
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4 pt-4">
              {/* Product selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  {formatDual("Mahsulot / Xomashyo", "Товар / Сырье", "Product")} <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.productId}
                  onChange={(e) => {
                    const pId = e.target.value
                    const p = products.find(x => x.id === parseInt(pId))
                    const invItem = inventory.find(x => x.id === parseInt(pId))
                    setForm(prev => ({
                      ...prev,
                      productId: pId,
                      unit: p?.unit || prev.unit,
                      quantity: invItem?.neededQuantity > 0 ? invItem.neededQuantity.toString() : prev.quantity
                    }))
                  }}
                  required
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-semibold"
                >
                  <option value="">{formatDual("-- Mahsulotni tanlang --", "-- Выберите товар --", "-- Select product --")}</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {formatDual(getProductName(p.name, 'uz'), p.name, getProductName(p.name, 'en'))} ({formatUnit(p.unit || 'kg')})
                    </option>
                  ))}
                </select>
              </div>

              {/* Quantity & Unit */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    {formatDual("Buyurtma Miqdori", "Количество заказа", "Quantity")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Masalan: 3000"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    {formatDual("Birlik", "Единица", "Unit")}
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                  >
                    <option value="kg">{formatUnit('kg')}</option>
                    <option value="dona">{formatUnit('dona')}</option>
                    <option value="litr">{formatUnit('litr')}</option>
                    <option value="quti">{formatDual('quti', 'кор', 'box')}</option>
                    <option value="tonna">{formatUnit('tn')}</option>
                  </select>
                </div>
              </div>

              {/* Date & Time Window */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    {formatDual("Kelishi Kerak Bo'lgan Sana", "Ожидаемая дата", "Expected Delivery Date")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.expectedDate}
                    onChange={(e) => setForm({ ...form, expectedDate: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    {formatDual("Vaqt Oralig'i", "Интервал времени", "Time Range")}
                  </label>
                  <input
                    type="text"
                    placeholder="09:00 - 12:00"
                    value={form.timeRange}
                    onChange={(e) => setForm({ ...form, timeRange: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              {/* Omborchi Izohi */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  {formatDual("Omborchi Izohi (Ta'minot Bo'limiga)", "Примечание склада (Для снабжения)", "Warehouse Note (For Supply)")}
                </label>
                <textarea
                  rows={3}
                  placeholder={formatDual("Masalan: Tomat qolmadi, sexga zudlik bilan kerak...", "Например: Закончились томаты, срочно нужны в цех...", "E.g. Out of tomatoes, urgently needed in production...")}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 resize-none"
                />
              </div>


              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-750">
                <button
                  type="button"
                  onClick={() => setShowOrderModal(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800 hover:bg-slate-200 dark:hover:bg-dark-750 transition-colors"
                >
                  {formatDual("Bekor qilish", "Отмена", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-md shadow-blue-600/30 transition-all disabled:opacity-50"
                >
                  {savingOrder && <Loader2 size={16} className="animate-spin" />}
                  <span>{formatDual("Buyurtmani Tasdiqlash", "Подтвердить заказ", "Confirm Order")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: Yetkazib Berishni Prixod bilan Solishtirish (Reconciliation) */}
      {/* ========================================================================= */}
      {showReconcileModal && selectedOrder && mounted && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setShowReconcileModal(false)}
        >
          <div 
            className="w-full max-w-xl bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl shadow-2xl p-6 overflow-hidden max-h-[92vh] overflow-y-auto animate-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-dark-750">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-600/20 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-sm">
                  <FileCheck2 size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">{formatDual("Xarid Buyurtmasi & Kirimni Solishtirish", "Сверка заказа и фактического прихода", "Reconcile Order & Arrival")}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatDual("Buyurtma", "Заказ", "Order")} #{selectedOrder.id} • <span className="font-bold text-slate-700 dark:text-slate-200">{selectedOrder.productName}</span>
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowReconcileModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dark-800 transition-colors"
              >
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveReconcile} className="space-y-4 pt-4">
              {/* Order Reference Card */}
              <div className="bg-slate-50 dark:bg-dark-800/80 p-3.5 rounded-2xl border border-slate-200 dark:border-dark-700/80 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[11px]">{formatDual("Buyurtma qilingan hajm:", "Количество в заказе:", "Ordered quantity:")}</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white font-mono">
                    {selectedOrder.quantity.toLocaleString()} {formatUnit(selectedOrder.unit)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[11px]">{formatDual("Yetkazib beruvchi:", "Поставщик:", "Supplier:")}</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200 block truncate">
                    {selectedOrder.supplierName}
                  </span>
                </div>
              </div>

              {/* Matched ShopArrival Suggestions (Avtomatik Topilgan Kirimlar) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-500" />
                    {formatDual("Tizimda Topilgan Mos Kirimlar (ShopArrival)", "Совпадающие приходы на складе", "Matched Arrivals on Stock")}
                  </span>
                  {loadingMatchedArrivals && <Loader2 size={13} className="animate-spin text-blue-500" />}
                </div>

                {matchedArrivalsList.length > 0 ? (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {matchedArrivalsList.map((arr) => (
                      <div 
                        key={arr.id}
                        className="bg-slate-50 dark:bg-dark-800 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700 flex items-center justify-between text-xs hover:border-emerald-500/50 transition-all"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">{arr.quantity.toLocaleString()} {formatUnit(selectedOrder.unit || 'kg')}</span>
                            <span className="text-[10px] bg-slate-200 dark:bg-dark-700 text-slate-700 dark:text-slate-300 px-1.5 py-0.2 rounded font-mono">{arr.batch || `#${arr.id}`}</span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">{arr.date}</span>
                          </div>
                          <span className="text-[11px] text-slate-600 dark:text-slate-400 block truncate max-w-[240px]">
                            {arr.supplier || "Noma'lum ta'minotchi"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectMatchedArrival(arr)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-500/30 transition-all"
                        >
                          {formatDual("Tanlash", "Выбрать", "Use")}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-dark-800/40 p-2.5 rounded-xl border border-slate-200 dark:border-dark-700/50 italic">
                    {formatDual("Aynan mos keluvchi oxirgi kirim topilmadi. Quyida qo'lda kiriting.", "Автоматических приходов не найдено. Введите вручную ниже.", "No exact arrival found. Enter manually below.")}
                  </div>
                )}
              </div>

              {/* Quantities input: Delivered, Accepted, Rejected */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    {formatDual("Kelgan Miqdor", "Привезено", "Delivered")}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={reconcileForm.deliveredQuantity}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, deliveredQuantity: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    {formatDual("Qabul Qilingan", "Принято", "Accepted")}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={reconcileForm.acceptedQuantity}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, acceptedQuantity: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    {formatDual("Brak / Qaytarilgan", "Возвращено (брак)", "Rejected")}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={reconcileForm.rejectedQuantity}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, rejectedQuantity: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-2 text-rose-600 dark:text-rose-400 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500 font-mono font-bold"
                  />
                </div>
              </div>

              {/* Dynamic Shortage Display */}
              {(() => {
                const del = parseFloat(reconcileForm.deliveredQuantity) || 0
                const shortage = selectedOrder.quantity - del
                return (
                  <div className={`p-3 rounded-2xl border flex flex-wrap gap-1 items-center justify-between text-xs ${
                    shortage > 0 
                      ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300' 
                      : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                  }`}>
                    <span>{formatDual("Farq / Kamomad:", "Разница / Недостача:", "Difference / Shortage:")}</span>
                    <span className="font-black text-sm font-mono">
                      {shortage > 0 ? `-${shortage.toFixed(2)} ${formatUnit(selectedOrder.unit)}` : formatDual("0 (To'liq yetkazildi)", "0 (Полная поставка)", "0 (Fully delivered)")}
                    </span>
                  </div>
                )
              })()}

              {/* Status Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  {formatDual("Buyurtma Holati", "Статус заказа", "Order Status")}
                </label>
                <select
                  value={reconcileForm.status}
                  onChange={(e) => setReconcileForm({ ...reconcileForm, status: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 font-semibold"
                >
                  <option value="DELIVERED">{formatDual("Bajarildi (Yetkazildi)", "Выполнен (Доставлено)", "Delivered")}</option>
                  <option value="PENDING">{formatDual("Kutilmoqda", "Ожидается", "Pending")}</option>
                  <option value="DELAYED">{formatDual("Kechikdi", "Просрочен", "Delayed")}</option>
                  <option value="CANCELLED">{formatDual("Bekor qilindi", "Отменён", "Cancelled")}</option>
                </select>
              </div>

              {/* Sync to ShopArrival checkbox */}
              <div className="bg-slate-50 dark:bg-dark-800/80 p-3 rounded-2xl border border-slate-200 dark:border-dark-700/80 space-y-2">
                <label className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={reconcileForm.syncArrival}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, syncArrival: e.target.checked })}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-0 bg-white dark:bg-dark-900 border-slate-300 dark:border-dark-700"
                  />
                  <span>{formatDual("Ushbu partiyani ombor kirimiga (ShopArrival) avtomatik kiritish", "Автоматически записать в приход склада (ShopArrival)", "Auto-record to Warehouse ShopArrival")}</span>
                </label>

                {reconcileForm.syncArrival && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      {formatDual("Partiya Raqami", "Номер партии", "Batch Number")}
                    </label>
                    <input
                      type="text"
                      placeholder="PRX-ORD-..."
                      value={reconcileForm.arrivalBatch}
                      onChange={(e) => setReconcileForm({ ...reconcileForm, arrivalBatch: e.target.value })}
                      className="w-full bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  {formatDual("Izoh / Dalolatnoma Raqami", "Примечание / Номер акта", "Notes / Inspection Act")}
                </label>
                <input
                  type="text"
                  placeholder={formatDual("Solishtiruv yoki dalolatnoma sababi...", "Причина расхождения, номер акта...", "Reconcile notes, act number...")}
                  value={reconcileForm.notes}
                  onChange={(e) => setReconcileForm({ ...reconcileForm, notes: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-dark-750">
                <button
                  type="button"
                  onClick={() => setShowReconcileModal(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dark-800 hover:bg-slate-200 dark:hover:bg-dark-750 transition-colors"
                >
                  {formatDual("Bekor qilish", "Отмена", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={savingReconcile}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-600/30 transition-all disabled:opacity-50"
                >
                  {savingReconcile && <Loader2 size={16} className="animate-spin" />}
                  <span>{formatDual("Solishtirishni Saqlash", "Сохранить сверку", "Save Reconciliation")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
