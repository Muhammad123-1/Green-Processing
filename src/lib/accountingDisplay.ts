type DualFn = (uz: string, ru: string, en?: string) => string

export function formatAccountingDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value || '—')
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function localizeAccountingCategory(category: string | null | undefined, formatDual: DualFn): string {
  switch ((category || '').toUpperCase()) {
    case 'SALES_REVENUE':
      return formatDual('Savdodan tushum', 'Выручка от продаж', 'Sales Revenue')
    case 'RAW_MATERIALS':
      return formatDual('Xomashyo xaridi', 'Закупка сырья', 'Raw Materials')
    case 'GENERAL':
      return formatDual('Umumiy', 'Общие', 'General')
    case 'SALARY':
      return formatDual('Oylik maosh', 'Зарплата', 'Salary')
    case 'SALES':
      return formatDual("Mijoz to'lovi", 'Оплата от клиента', 'Customer Payment')
    case 'UTILITIES':
      return formatDual('Kommunal va soliq', 'Коммунальные и налоги', 'Utilities & Tax')
    case 'LOGISTICS':
      return formatDual("Yo'l kira (Logistika)", 'Транспорт (Логистика)', 'Logistics')
    default:
      return category || '—'
  }
}

export function localizeBankAccountName(name: string | null | undefined, formatDual: DualFn): string {
  const raw = (name || '').trim()
  if (!raw) return '—'
  if (raw === 'Asosiy Hisob Raqam (Bank)') {
    return formatDual('Asosiy hisob raqam (Bank)', 'Основной счёт (Банк)', 'Main Account (Bank)')
  }
  if (raw === 'Naqd Kassa') {
    return formatDual('Naqd kassa', 'Наличная касса', 'Cash Register')
  }
  if (raw === 'Korporativ Karta') {
    return formatDual('Korporativ karta', 'Корпоративная карта', 'Corporate Card')
  }
  return raw
}

export function localizeTransactionDescription(description: string | null | undefined, formatDual: DualFn): string {
  const raw = (description || '').trim()
  if (!raw) return '-'

  const invoiceMatch = raw.match(/^(INV-[\w-]+)\s+schot-faktura\s+bo['’`]?yicha\s+to['’`]?lov(?:\s*\(([^)]+)\))?$/i)
  if (invoiceMatch) {
    const inv = invoiceMatch[1]
    const client = invoiceMatch[2] ? ` (${invoiceMatch[2]})` : ''
    return formatDual(
      `${inv} hisob-faktura to'lovi${client}`,
      `Оплата по счёту ${inv}${client}`,
      `Payment for ${inv}${client}`
    )
  }

  const debtMatch = raw.match(/^(.+?)\s+xomashyo\s+qarzini\s+to['’`]?lash$/i)
  if (debtMatch) {
    const supplier = debtMatch[1].trim()
    return formatDual(
      `${supplier} — xomashyo qarzi to'lovi`,
      `Погашение долга за сырьё (${supplier})`,
      `Raw material debt payment (${supplier})`
    )
  }

  return raw
}

export function localizeInvoiceStatus(status: string | null | undefined, formatDual: DualFn): string {
  switch ((status || '').toUpperCase()) {
    case 'PAID':
      return formatDual("To'langan", 'Оплачено', 'Paid')
    case 'PARTIAL':
      return formatDual("Qisman to'langan", 'Частично оплачено', 'Partial')
    case 'UNPAID':
      return formatDual("To'lanmagan", 'Не оплачено', 'Unpaid')
    default:
      return status || '—'
  }
}
