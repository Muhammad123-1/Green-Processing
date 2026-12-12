'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Loader2, Package, Search } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { matchesMultilingualSearch, resolveLocalizedProductName } from '@/lib/productI18n'

type Product = { id: number; name: string; nameUz?: string; nameRu?: string; nameEn?: string; tier?: 'MAIN' | 'SECONDARY' }

/** The supply department's product list: names only. Main products first, one button to the secondary ones and back. */
export default function ProductNamesList() {
  const { lang, formatDual } = useLanguage()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [secondary, setSecondary] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    fetch('/api/products?includeSecondary=1', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error()
        const data = await r.json()
        setProducts(Array.isArray(data) ? data : [])
      })
      .catch(() => setFailed(true))
  }, [])

  const groups = useMemo(() => {
    const q = search.trim()
    const found = (products || [])
      .filter((p) => !q || matchesMultilingualSearch(p, q))
      .map((p) => ({ id: p.id, tier: p.tier, label: resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang }) }))
      .sort((a, b) => a.label.localeCompare(b.label, lang === 'ru' ? 'ru' : 'uz'))
    return { main: found.filter((p) => p.tier !== 'SECONDARY'), secondary: found.filter((p) => p.tier === 'SECONDARY') }
  }, [products, search, lang])

  const mainLabel = formatDual('Asosiy mahsulotlar', 'Основные продукты', 'Main products')
  const secondaryLabel = formatDual('Ikkilamchi mahsulotlar', 'Второстепенные продукты', 'Secondary products')
  const shown = secondary ? groups.secondary : groups.main
  const other = secondary ? groups.main : groups.secondary

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-12">
      <PageHeader
        chip={formatDual("Ta'minot", 'Снабжение', 'Supply')}
        chipIcon={Package}
        title={secondary ? secondaryLabel : mainLabel}
        actions={
          <button
            type="button"
            onClick={() => setSecondary((v) => !v)}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <ArrowLeftRight size={16} />
            {secondary ? mainLabel : secondaryLabel}
            {products && <span className="tabular-nums opacity-80">({other.length})</span>}
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <div className="flex items-center gap-3 border-b border-slate-200 p-3 dark:border-dark-750">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={formatDual('Mahsulot nomi...', 'Название продукта...', 'Product name...')}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-dark-700 dark:bg-dark-800 dark:text-white"
            />
          </div>
          {products && <span className="shrink-0 text-sm tabular-nums text-slate-500 dark:text-slate-400">{formatDual(`${shown.length} ta`, `${shown.length} шт`, `${shown.length}`)}</span>}
        </div>

        {failed ? (
          <EmptyState icon={Package} title={formatDual('Mahsulotlarni yuklab bo‘lmadi', 'Не удалось загрузить продукты', 'Could not load products')} />
        ) : !products ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 size={18} className="animate-spin" /> {formatDual('Yuklanmoqda...', 'Загрузка...', 'Loading...')}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState icon={Package} title={formatDual('Mahsulot topilmadi', 'Ничего не найдено', 'Nothing found')}>
            {search.trim() && other.length > 0 && formatDual(`Boshqa ro'yxatda ${other.length} ta bor — yuqoridagi tugmani bosing.`, `В другом списке найдено: ${other.length} — нажмите кнопку выше.`, `${other.length} found in the other list — use the button above.`)}
          </EmptyState>
        ) : (
          <ol className="grid gap-px bg-slate-200 dark:bg-dark-750 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p, i) => (
              <li key={p.id} className="flex items-baseline gap-3 bg-white px-4 py-3 text-sm dark:bg-dark-900">
                <span className="w-7 shrink-0 text-right tabular-nums text-slate-400">{i + 1}</span>
                <span className="font-medium text-slate-900 dark:text-white">{p.label}</span>
              </li>
            ))}
            {/* fill the last row so the grid lines do not show as a grey block */}
            {Array.from({ length: (3 - (shown.length % 3)) % 3 }, (_, i) => (
              <li key={`fill-${i}`} aria-hidden className="hidden bg-white dark:bg-dark-900 lg:block" />
            ))}
            {shown.length % 2 === 1 && <li aria-hidden className="hidden bg-white dark:bg-dark-900 sm:block lg:hidden" />}
          </ol>
        )}
      </div>
    </div>
  )
}
