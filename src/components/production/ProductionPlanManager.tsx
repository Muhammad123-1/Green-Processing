'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Calendar, CheckCircle2, Edit3, Loader2, Play, Plus, Save, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { tashkentDate } from '@/lib/reportPeriod'
import { resolveLocalizedProductName } from '@/lib/productI18n'
import { localizeUnit } from '@/lib/units'

interface ProductOption {
  id: number
  name: string
  nameUz?: string
  nameRu?: string
  nameEn?: string
  unit: string
  type: string
}

interface PlanRecord {
  id: string
  planDate: string
  productId: number
  productName: string
  plannedQuantity: number
  unit: string
  notes?: string | null
  createdBy?: string | null
  updatedBy?: string | null
  updatedAt: string
}

interface Props {
  products: ProductOption[]
  lang: string
  canEdit: boolean
  onStartProductionFromPlan?: (plan: PlanRecord) => void
}

export default function ProductionPlanManager({ products, lang, canEdit, onStartProductionFromPlan }: Props) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const [planDate, setPlanDate] = useState(() => tashkentDate())
  const [productId, setProductId] = useState<string>('')
  const [plannedQuantity, setPlannedQuantity] = useState<string>('')
  const [unit, setUnit] = useState<string>('kg')
  const [notes, setNotes] = useState<string>('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [plans, setPlans] = useState<PlanRecord[]>([])
  const [liveOrders, setLiveOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Finished goods or all active products (user must clearly pick the output/finished product)
  const finishedOrSelectable = React.useMemo(() => {
    const fin = products.filter((p) => p.type === 'FINISHED_GOOD')
    return fin.length > 0 ? products : products
  }, [products])

  const loadPlans = useCallback(async () => {
    setLoading(true)
    try {
      const monthFrom = `${planDate.slice(0, 7)}-01`
      const y = Number(planDate.slice(0, 4))
      const m = Number(planDate.slice(5, 7))
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
      const monthTo = `${planDate.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`
      const res = await fetch(`/api/production/plans?from=${monthFrom}&to=${monthTo}`, { cache: 'no-store' })
      const json = await res.json()
      if (res.ok && json.success) {
        setPlans(json.plans || [])
        setLiveOrders(json.liveOrders || [])
      }
    } catch {
      toast.error(t('Rejalarni yuklashda xatolik', 'Ошибка загрузки планов', 'Failed to load plans'))
    } finally {
      setLoading(false)
    }
  }, [planDate])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  const handleProductSelect = (val: string) => {
    setProductId(val)
    const found = products.find((p) => String(p.id) === val)
    if (found) setUnit(found.unit || 'kg')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) return
    const qty = Number(plannedQuantity)
    if (!editingId && !productId) {
      toast.error(t('Mahsulotni tanlang', 'Выберите продукт', 'Select a product'))
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(t('Miqdor 0 dan katta bo‘lishi kerak', 'Количество должно быть > 0', 'Quantity must be > 0'))
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/production/plans', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingId
            ? { id: editingId, plannedQuantity: qty, unit, notes }
            : { planDate, productId: Number(productId), plannedQuantity: qty, unit, notes }
        ),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || t('Saqlashda xatolik', 'Ошибка сохранения', 'Failed to save'))
        return
      }
      toast.success(editingId ? t('Reja yangilandi', 'План обновлен', 'Plan updated') : t('Kunlik reja saqlandi', 'Дневной план сохранен', 'Daily plan saved'))
      setEditingId(null)
      setPlannedQuantity('')
      setNotes('')
      loadPlans()
    } catch {
      toast.error(t('Tarmoq xatosi', 'Ошибка сети', 'Network error'))
    } finally {
      setSaving(false)
    }
  }

  const handleCancelPlan = async (id: string) => {
    if (!canEdit) return
    try {
      const res = await fetch(`/api/production/plans?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (res.ok) {
        toast.success(t('Reja bekor qilindi', 'План отменен', 'Plan cancelled'))
        loadPlans()
      }
    } catch {
      toast.error(t('Xatolik', 'Ошибка', 'Error'))
    }
  }

  return (
    <div className="space-y-5">
      {canEdit && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar size={18} className="text-indigo-500" />
                {editingId
                  ? t('Rejani tahrirlash', 'Редактировать план', 'Edit Plan')
                  : t('Kunlik ishlab chiqarish rejasini kiritish', 'Ввод дневного плана производства', 'Enter Daily Production Plan')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  'Faqat tayyor mahsulot chiqish rejasini kiriting (xomashyo sarfi reja sifatida ishlatilmaydi).',
                  'Укажите план выпуска готовой продукции.',
                  'Specify finished product output plan.'
                )}
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null)
                  setPlannedQuantity('')
                  setNotes('')
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 bg-slate-100 dark:bg-dark-800"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-500 mb-1">{t('Reja sanasi', 'Дата плана', 'Plan date')}</label>
              <input
                type="date"
                value={planDate}
                disabled={Boolean(editingId)}
                onChange={(e) => setPlanDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block font-bold text-slate-500 mb-1">{t('Tayyor mahsulot', 'Продукт', 'Product')}</label>
              <select
                value={productId}
                disabled={Boolean(editingId)}
                onChange={(e) => handleProductSelect(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-bold text-slate-900 dark:text-white"
              >
                <option value="">— {t('Tanlang', 'Выберите', 'Select')} —</option>
                {finishedOrSelectable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang })} ({localizeUnit(p.unit, lang)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">{t('Reja miqdori', 'План кол-во', 'Planned qty')}</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={plannedQuantity}
                  onChange={(e) => setPlannedQuantity(e.target.value)}
                  placeholder="1000"
                  className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
                />
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-2 py-2 font-bold text-slate-900 dark:text-white"
                >
                  <option value="kg">{localizeUnit('kg', lang)}</option>
                  <option value="dona">{localizeUnit('dona', lang)}</option>
                  <option value="quti">{t('quti', 'кор', 'box')}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-500 mb-1">{t('Izoh (ixtiyoriy)', 'Примечание', 'Note')}</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('Smena yoki liniya...', 'Смена / линия...', 'Shift / line...')}
                className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : editingId ? <Save size={14} /> : <Plus size={14} />}
              <span>{editingId ? t('O‘zgarishlarni saqlash', 'Сохранить', 'Save changes') : t('Rejani saqlash', 'Сохранить план', 'Save plan')}</span>
            </button>
          </div>
        </form>
      )}

      {/* Plans Table */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 dark:border-dark-800 flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-500" />
            {t(`Tanlangan oy (${planDate.slice(0, 7)}) uchun kunlik rejalar`, `Дневные планы за ${planDate.slice(0, 7)}`, `Daily plans for ${planDate.slice(0, 7)}`)} ({plans.length})
          </h4>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">
            <Loader2 size={24} className="animate-spin mx-auto mb-2 text-indigo-500" />
            {t('Yuklanmoqda...', 'Загрузка...', 'Loading...')}
          </div>
        ) : plans.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            {t('Ushbu oy uchun hali ishlab chiqarish rejasi kiritilmagan.', 'Планы производства за этот месяц еще не введены.', 'No production plans entered for this month yet.')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-dark-800 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-dark-750">
                <tr>
                  <th className="p-3.5">{t('Sana', 'Дата', 'Date')}</th>
                  <th className="p-3.5">{t('Mahsulot', 'Продукт', 'Product')}</th>
                  <th className="p-3.5 text-right">{t('Reja miqdori', 'План', 'Planned')}</th>
                  <th className="p-3.5 text-center">{t('Holat', 'Статус', 'Status')}</th>
                  <th className="p-3.5">{t('Kiritgan', 'Автор', 'Created by')}</th>
                  <th className="p-3.5">{t('Izoh', 'Примечание', 'Note')}</th>
                  {canEdit && <th className="p-3.5 text-right">{t('Amallar', 'Действия', 'Actions')}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                {plans.map((p) => {
                  const matchedOrders = liveOrders.filter(
                    (lo) => lo.planId === p.id || (lo.date === p.planDate && lo.productId === p.productId)
                  )
                  const inProg = matchedOrders.some((lo) => lo.status === 'IN_PROGRESS')
                  const completedQty = matchedOrders
                    .filter((lo) => lo.status === 'COMPLETED')
                    // Only real recorded output counts as done; the plan is never counted as produced
                    .reduce((sum, lo) => sum + (Number(lo.actualOutput) || 0), 0)
                  const allAutoSaved = completedQty > 0 && matchedOrders.some((lo) => lo.autoCompleted)
                  return (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-dark-800/40">
                    <td className="p-3.5 font-mono font-bold text-slate-800 dark:text-slate-200">{p.planDate}</td>
                    <td className="p-3.5 font-bold text-slate-900 dark:text-white">
                      {resolveLocalizedProductName({ productId: p.productId, rawName: p.productName, lang })}
                    </td>
                    <td className="p-3.5 text-right font-mono font-black text-indigo-600 dark:text-indigo-400">
                      {p.plannedQuantity.toLocaleString()} {localizeUnit(p.unit, lang)}
                    </td>
                    <td className="p-3.5 text-center">
                      {inProg ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                          {t('Jarayonda', 'В процессе', 'In Progress')}
                        </span>
                      ) : completedQty > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                          {t('Chiqarilgan', 'Выпущено', 'Completed')} ({completedQty.toLocaleString()} {localizeUnit(p.unit, lang)})
                          {allAutoSaved ? ` · ${t('Avto', 'Авто', 'Auto')}` : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-dark-800 text-slate-500 dark:text-slate-400">
                          {t('Rejada', 'В плане', 'Planned')}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-slate-500">{p.updatedBy || p.createdBy || '—'}</td>
                    <td className="p-3.5 text-slate-500">{p.notes || '—'}</td>
                    {canEdit && (
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {onStartProductionFromPlan && (
                            <button
                              type="button"
                              onClick={() => onStartProductionFromPlan(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold transition-colors"
                              title={t('Ishlab chiqarishni boshlash', 'Начать производство', 'Start production')}
                            >
                              <Play size={11} fill="currentColor" />
                              <span>{t('Boshlash', 'Начать', 'Start')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(p.id)
                              setPlanDate(p.planDate)
                              setProductId(String(p.productId))
                              setPlannedQuantity(String(p.plannedQuantity))
                              setUnit(p.unit)
                              setNotes(p.notes || '')
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-dark-800 text-slate-500 hover:text-amber-600"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelPlan(p.id)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-dark-800 text-slate-500 hover:text-rose-600"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
