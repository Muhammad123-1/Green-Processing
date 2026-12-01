/**
 * Trilingual (UZ / RU / EN) label dictionary for Supply / Procurement workspace.
 * Calculations remain language-independent; only display strings localize.
 */

export type SupplyLang = 'uz' | 'ru' | 'en'

export function tr(lang: string, uz: string, ru: string, en: string): string {
  if (lang === 'ru') return ru
  if (lang === 'en') return en
  return uz
}

export const SUPPLY_TAB_LABELS: Record<
  'overview' | 'demand' | 'requests' | 'orders' | 'suppliers' | 'deliveries' | 'analytics' | 'finance',
  { uz: string; ru: string; en: string }
> = {
  overview: { uz: 'Umumiy ko‘rinish', ru: 'Обзор', en: 'Overview' },
  demand: { uz: 'Ehtiyoj va xarid rejasi', ru: 'Потребность и план закупок', en: 'Demand & Procurement Plan' },
  requests: { uz: 'Xarid talabnomalari (PR)', ru: 'Заявки на закупку (PR)', en: 'Purchase Requests (PR)' },
  orders: { uz: 'Xarid buyurtmalari (PO)', ru: 'Заказы поставщикам (PO)', en: 'Purchase Orders (PO)' },
  suppliers: { uz: 'Ta’minotchilar', ru: 'Поставщики', en: 'Suppliers' },
  deliveries: { uz: 'Yetkazib berish va qabul', ru: 'Доставка и приёмка', en: 'Deliveries & Incoming QC' },
  analytics: { uz: 'Narxlar va xarid analitikasi', ru: 'Цены и аналитика закупок', en: 'Prices & Spend Analytics' },
  finance: { uz: 'Xarajat va shartnomalar', ru: 'Расходы и договоры', en: 'Spend, Budgets & Contracts' },
}

export function getPrStatusLabel(status: string, lang: string): string {
  switch (status) {
    case 'DRAFT':
      return tr(lang, 'Qoralama', 'Черновик', 'Draft')
    case 'SUBMITTED':
      return tr(lang, 'Tasdiqlashga yuborilgan', 'На утверждении', 'Submitted')
    case 'APPROVED':
      return tr(lang, 'Tasdiqlangan', 'Утверждена', 'Approved')
    case 'REJECTED':
      return tr(lang, 'Rad etilgan', 'Отклонена', 'Rejected')
    case 'ORDERED':
      return tr(lang, 'Buyurtma berilgan', 'Заказано', 'Ordered')
    case 'CLOSED':
      return tr(lang, 'Yopilgan', 'Закрыта', 'Closed')
    case 'CANCELLED':
      return tr(lang, 'Bekor qilingan', 'Отменена', 'Cancelled')
    default:
      return status
  }
}

export function getPoStatusLabel(status: string, lang: string, isOverdue?: boolean): string {
  const base = (() => {
    switch (status) {
      case 'DRAFT':
        return tr(lang, 'Qoralama', 'Черновик', 'Draft')
      case 'APPROVED':
        return tr(lang, 'Tasdiqlangan', 'Утверждён', 'Approved')
      case 'ORDERED':
        return tr(lang, 'Yuborilgan / Yo‘lda', 'Отправлен / В пути', 'Ordered / In Transit')
      case 'PARTIALLY_RECEIVED':
        return tr(lang, 'Qisman qabul qilingan', 'Частично принят', 'Partially Received')
      case 'RECEIVED':
        return tr(lang, 'To‘liq qabul qilingan', 'Полностью принят', 'Received')
      case 'CANCELLED':
        return tr(lang, 'Bekor qilingan', 'Отменён', 'Cancelled')
      default:
        return status
    }
  })()
  if (isOverdue && status !== 'RECEIVED' && status !== 'CANCELLED') {
    return `${base} • ${tr(lang, 'Kechikkan', 'Просрочен', 'Overdue')}`
  }
  return base
}

export function getDemandStatusLabel(status: string, lang: string): string {
  switch (status) {
    case 'OUT_OF_STOCK':
      return tr(lang, 'Tugagan', 'Нет в наличии', 'Out of Stock')
    case 'BLOCKED_ONLY':
      return tr(lang, 'Bloklangan / Yaroqsiz', 'Заблокировано', 'Blocked Only')
    case 'LOW':
      return tr(lang, 'Kam qolgan / Xarid kerak', 'Мало / Нужна закупка', 'Low / Buy Needed')
    case 'EXCESS':
      return tr(lang, 'Ortiqcha zaxira', 'Избыток', 'Excess')
    case 'SUFFICIENT':
      return tr(lang, 'Yetarli', 'Достаточно', 'Sufficient')
    case 'NEGATIVE_INTEGRITY_ERROR':
      return tr(lang, 'Tafovut (Manfiy)', 'Расхождение (Минус)', 'Negative Discrepancy')
    default:
      return tr(lang, 'Noma’lum / Me’yor yo‘q', 'Неизвестно / Нет норм', 'Unknown / Unconfigured')
  }
}

export function formatNumberSupply(
  value: number | null | undefined,
  lang: string = 'uz',
  decimals = 2
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const locale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ'
  return value.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })
}
