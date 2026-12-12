'use client'

/** The warehouse's product list: name, unit and temperature norm. Parameters are entered once, when adding. */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Layers, Loader2, Package, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, PillTabs, TD, TH, THEAD, TR } from '@/components/common/PageKit'
import ChainModal from '@/components/chain/ChainModal'
import { INPUT, api } from '@/components/chain/chainClient'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { matchesMultilingualSearch, resolveLocalizedProductName } from '@/lib/productI18n'

type Product = {
  id: number
  name: string
  nameUz?: string
  nameRu?: string
  nameEn?: string
  unit: string
  tier?: 'MAIN' | 'SECONDARY'
  defaultTemperature?: string | null
  minTemperature?: number | null
  maxTemperature?: number | null
}

const deg = (n: number) => `${n > 0 ? '+' : ''}${n}`
function temperatureOf(p: Product): string {
  const { minTemperature: a, maxTemperature: b } = p
  if (a != null && b != null) return `${deg(a)} … ${deg(b)} °C`
  if (a != null) return `≥ ${deg(a)} °C`
  if (b != null) return `≤ ${deg(b)} °C`
  return p.defaultTemperature?.trim() || '—'
}

const UNITS = ['kg', 'dona', 'litr']
/** stored category, then its name in Uzbek, Russian, English */
const CATEGORIES: [string, string, string, string][] = [
  ['Xomashyo', 'Xomashyo', 'Сырьё', 'Raw material'],
  ['Qadoqlash', 'Qadoqlash', 'Упаковка', 'Packaging'],
  ['Kimyoviy vositalar', 'Kimyoviy vositalar', 'Химия', 'Chemicals'],
  ["Xo'jalik va gigiyena", "Xo'jalik va gigiyena", 'Хозтовары и гигиена', 'Household and hygiene'],
]
const num = (s: string) => (s.trim() ? Number(s.trim().replace(',', '.').replace('−', '-')) : null)

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
      <span className="mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

function AddProduct({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { formatDual, formatUnit } = useLanguage()
  const [f, setF] = useState({ nameUz: '', nameRu: '', nameEn: '', unit: 'kg', category: CATEGORIES[0][0], min: '', max: '' })
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const min = num(f.min)
    const max = num(f.max)
    if (Number.isNaN(min) || Number.isNaN(max)) {
      toast.error(formatDual('Haroratni son bilan yozing', 'Температуру укажите числом', 'Enter the temperature as a number'))
      return
    }
    if (min != null && max != null && min > max) {
      toast.error(formatDual('Eng past harorat eng yuqorisidan katta', 'Минимум больше максимума', 'The minimum is above the maximum'))
      return
    }
    setSaving(true)
    try {
      await api('/api/products', {
        name: f.nameRu.trim(),
        nameUz: f.nameUz.trim(),
        nameRu: f.nameRu.trim(),
        nameEn: f.nameEn.trim(),
        unit: f.unit,
        category: f.category,
        minTemperature: min == null ? '' : String(min),
        maxTemperature: max == null ? '' : String(max),
        type: f.category === 'Qadoqlash' ? 'PACKAGING' : 'RAW_MATERIAL',
      })
      toast.success(formatDual("Mahsulot qo'shildi", 'Продукт добавлен', 'Product added'))
      onDone()
    } catch (err: any) {
      toast.error(err.message)
      setSaving(false)
    }
  }

  return (
    <ChainModal title={formatDual("Mahsulot qo'shish", 'Добавить продукт', 'Add a product')} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label={formatDual("Nomi (o'zbekcha)", 'Название (узбекское)', 'Name (Uzbek)')}>
          <input className={INPUT} required value={f.nameUz} onChange={set('nameUz')} />
        </Field>
        <Field label={formatDual('Nomi (ruscha)', 'Название (русское)', 'Name (Russian)')}>
          <input className={INPUT} required value={f.nameRu} onChange={set('nameRu')} />
        </Field>
        <Field label={formatDual('Nomi (inglizcha)', 'Название (английское)', 'Name (English)')}>
          <input className={INPUT} required value={f.nameEn} onChange={set('nameEn')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={formatDual("O'lchov birligi", 'Единица', 'Unit')}>
            <select className={INPUT} value={f.unit} onChange={set('unit')}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {formatUnit(u)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={formatDual('Turi', 'Тип', 'Type')}>
            <select className={INPUT} value={f.category} onChange={set('category')}>
              {CATEGORIES.map(([value, uz, ru, en]) => (
                <option key={value} value={value}>
                  {formatDual(uz, ru, en)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={formatDual('Harorat, eng past °C', 'Температура от, °C', 'Temperature from, °C')}>
            <input className={INPUT} value={f.min} onChange={set('min')} />
          </Field>
          <Field label={formatDual('Harorat, eng yuqori °C', 'Температура до, °C', 'Temperature to, °C')}>
            <input className={INPUT} value={f.max} onChange={set('max')} />
          </Field>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {formatDual("Tekshirib saqlang: keyin faqat administrator o'zgartira oladi.", 'Проверьте перед сохранением: потом изменить сможет только администратор.', 'Check before saving: only the administrator can change it later.')}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:bg-dark-800 dark:text-slate-300">
            {formatDual('Bekor qilish', 'Отмена', 'Cancel')}
          </button>
          <button disabled={saving} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            {saving && <Loader2 size={16} className="animate-spin" />} {formatDual('Saqlash', 'Сохранить', 'Save')}
          </button>
        </div>
      </form>
    </ChainModal>
  )
}

export default function WarehouseProducts() {
  const { lang, formatDual, formatUnit } = useLanguage()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tier, setTier] = useState<'MAIN' | 'SECONDARY'>('MAIN')
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      setProducts(await api<Product[]>('/api/products?includeSecondary=1'))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const found = useMemo(() => {
    const q = search.trim()
    return (products || [])
      .filter((p) => !q || matchesMultilingualSearch(p, q))
      .map((p) => ({ ...p, label: resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang }) }))
      .sort((a, b) => a.label.localeCompare(b.label, lang === 'ru' ? 'ru' : 'uz'))
  }, [products, search, lang])
  const main = found.filter((p) => p.tier !== 'SECONDARY')
  const secondary = found.filter((p) => p.tier === 'SECONDARY')
  const shown = tier === 'MAIN' ? main : secondary

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillTabs
          value={tier}
          onChange={setTier}
          tabs={[
            { id: 'MAIN', label: formatDual('Asosiy', 'Основные', 'Main'), icon: Package, count: main.length },
            { id: 'SECONDARY', label: formatDual('Ikkilamchi', 'Второстепенные', 'Secondary'), icon: Layers, count: secondary.length },
          ]}
        />
        <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
          <Plus size={16} /> {formatDual("Mahsulot qo'shish", 'Добавить продукт', 'Add a product')}
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <div className="relative border-b border-slate-200 p-3 dark:border-dark-750">
          <Search size={16} className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={formatDual('Mahsulot nomi...', 'Название продукта...', 'Product name...')} className={`${INPUT} pl-9`} />
        </div>
        {failed ? (
          <EmptyState icon={Package} title={formatDual('Mahsulotlarni yuklab bo‘lmadi', 'Не удалось загрузить продукты', 'Could not load products')} />
        ) : !products ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 size={18} className="animate-spin" /> {formatDual('Yuklanmoqda...', 'Загрузка...', 'Loading...')}
          </div>
        ) : !shown.length ? (
          <EmptyState icon={Package} title={formatDual('Mahsulot topilmadi', 'Ничего не найдено', 'Nothing found')} />
        ) : (
          <table className="w-full text-sm">
            <thead className={THEAD}>
              <tr>
                <th className={`${TH} text-left`}>{formatDual('Mahsulot', 'Продукт', 'Product')}</th>
                <th className={`${TH} text-left`}>{formatDual('Birligi', 'Единица', 'Unit')}</th>
                <th className={`${TH} text-right`}>{formatDual("Harorat me'yori", 'Норма температуры', 'Temperature norm')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={TR}>
                  <td className={`${TD} font-medium text-slate-900 dark:text-white`}>{p.label}</td>
                  <td className={`${TD} text-slate-600 dark:text-slate-300`}>{formatUnit(p.unit)}</td>
                  <td className={`${TD} whitespace-nowrap text-right tabular-nums text-slate-900 dark:text-white`}>{temperatureOf(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {adding && (
        <AddProduct
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            void load()
          }}
        />
      )}
    </div>
  )
}
