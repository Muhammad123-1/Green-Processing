'use client'

/**
 * The one filter bar of every page with a product and a period: the product first, the period after it, the
 * page's own extras (sample switch, refresh) at the right end. Pages pass data only, so they all look alike.
 */
import React from 'react'
import { CalendarDays, Package } from 'lucide-react'
import PeriodPicker, { periodTitle } from '@/components/director/PeriodPicker'

type Picker = React.ComponentProps<typeof PeriodPicker>
export interface ProductChoice {
  value: string
  label: string
  /** heading the product is listed under */
  group?: string
}

export default function ProductPeriodBar({
  products,
  product,
  onProduct,
  placeholder,
  children,
  ...picker
}: Picker & {
  products: ProductChoice[]
  product: string
  onProduct: (value: string) => void
  /** the empty choice: «all products» or «choose a product» */
  placeholder?: string
  children?: React.ReactNode
}) {
  const L = (uz: string, ru: string, en: string) => (picker.lang === 'ru' ? ru : picker.lang === 'en' ? en : uz)
  const groups = [...new Set(products.map((p) => p.group ?? ''))]
  const option = (p: ProductChoice) => (
    <option key={p.value} value={p.value}>
      {p.label}
    </option>
  )
  const label = 'flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400'

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900 print:hidden">
      <label className="flex w-full items-center gap-2 sm:w-auto">
        <span className={label}>
          <Package size={15} className="text-emerald-600" /> {L('Mahsulot', 'Продукт', 'Product')}
        </span>
        <select
          value={product}
          onChange={(e) => onProduct(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-dark-700 dark:bg-dark-850 dark:text-white sm:w-60 sm:flex-none"
        >
          {placeholder && <option value="">{placeholder}</option>}
          {groups.map((g) => {
            const list = products.filter((p) => (p.group ?? '') === g).map(option)
            return g ? (
              <optgroup key={g} label={g}>
                {list}
              </optgroup>
            ) : (
              <React.Fragment key="">{list}</React.Fragment>
            )
          })}
        </select>
      </label>

      <div className="flex flex-wrap items-center gap-2 sm:border-l sm:border-slate-200 sm:pl-5 sm:dark:border-dark-700">
        <span className={label}>
          <CalendarDays size={15} className="text-emerald-600" /> {L('Muddat', 'Период', 'Period')}
        </span>
        <PeriodPicker {...picker} />
        <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{periodTitle(picker.kind, picker.sel, picker.today, picker.lang)}</span>
      </div>

      {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
    </div>
  )
}
