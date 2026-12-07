'use client'

import React, { useMemo, useState } from 'react'
import { AlertTriangle, Calculator, CheckCircle2, Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { calculateProcessBalance } from '@/lib/defectAnalyticsService'
import { resolveLocalizedProductName } from '@/lib/productI18n'
import { tashkentDate } from '@/lib/reportPeriod'
import { localizeUnit } from '@/lib/units'

interface ProductOption {
  id: number
  name: string
  nameUz?: string
  nameRu?: string
  nameEn?: string
  unit: string
}

interface Props {
  products: ProductOption[]
  lang: string
  userName?: string
}

export default function ProductionWasteEntry({ products, lang, userName }: Props) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const kgUnit = localizeUnit('kg', lang)

  const [incidentDate, setIncidentDate] = useState(() => tashkentDate())
  const [productName, setProductName] = useState('')
  const [batchNumber, setBatchNumber] = useState('')
  const [actNumber, setActNumber] = useState('')
  const [rawInputQty, setRawInputQty] = useState('')
  const [finishedOutputQty, setFinishedOutputQty] = useState('')
  const [defectQty, setDefectQty] = useState('')
  const [techWasteQty, setTechWasteQty] = useState('')
  const [reworkQty, setReworkQty] = useState('')
  const [reasonCategory, setReasonCategory] = useState('Tabiiy tozalash chiqindisi')
  const [responsiblePersonName, setResponsiblePersonName] = useState(userName || '')
  const [detailedComment, setDetailedComment] = useState('')
  const [saving, setSaving] = useState(false)

  const balance = useMemo(
    () =>
      calculateProcessBalance({
        rawInput: Number(rawInputQty) || 0,
        finishedOutput: Number(finishedOutputQty) || 0,
        confirmedDefect: Number(defectQty) || 0,
        confirmedTechWaste: Number(techWasteQty) || 0,
        reworkQty: Number(reworkQty) || 0,
      }),
    [rawInputQty, finishedOutputQty, defectQty, techWasteQty, reworkQty]
  )

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productName) {
      toast.error(t('Xomashyo mahsulotini tanlang', 'Выберите сырье', 'Select raw material'))
      return
    }
    const defVal = Number(defectQty) || 0
    const techVal = Number(techWasteQty) || 0
    if (defVal <= 0 && techVal <= 0) {
      toast.error(t('Brak yoki texnologik chiqindi miqdorini kiriting', 'Введите брак или тех. отход', 'Enter defect or tech waste qty'))
      return
    }

    setSaving(true)
    try {
      const selectedProd = products.find((p) => p.name === productName)
      const payloads: any[] = []
      if (defVal > 0) {
        payloads.push({
          productName,
          productId: selectedProd?.id,
          batchNumber: batchNumber || null,
          actNumber: actNumber || undefined,
          weightKg: defVal,
          stage: 'PROCESSING',
          wastageType: 'ACTUAL_DEFECT',
          reasonCategory,
          responsiblePersonName: responsiblePersonName || null,
          detailedComment: `${detailedComment ? detailedComment + ' · ' : ''}Input: ${balance.rawInput} kg, Output: ${balance.finishedOutput} kg`,
          incidentDate,
        })
      }
      if (techVal > 0) {
        payloads.push({
          productName,
          productId: selectedProd?.id,
          batchNumber: batchNumber || null,
          actNumber: actNumber ? `${actNumber}-TW` : undefined,
          weightKg: techVal,
          stage: 'PROCESSING',
          wastageType: 'NATURAL_TECH_WASTE',
          reasonCategory: 'Tabiiy tozalash va kesish chiqindisi',
          responsiblePersonName: responsiblePersonName || null,
          detailedComment: `${detailedComment ? detailedComment + ' · ' : ''}Input: ${balance.rawInput} kg, Output: ${balance.finishedOutput} kg`,
          incidentDate,
        })
      }

      for (const body of payloads) {
        const res = await fetch('/api/director/wastage-logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.error || 'Saqlashda xatolik')
        }
      }

      toast.success(t('Brak va chiqindi dalolatnomasi saqlandi!', 'Акт брака и отходов сохранен!', 'Defect and waste log saved!'))
      setDefectQty('')
      setTechWasteQty('')
      setReworkQty('')
      setDetailedComment('')
    } catch (err: any) {
      toast.error(err?.message || t('Xatolik yuz berdi', 'Произошла ошибка', 'Error occurred'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-5 shadow-sm space-y-4"
      >
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator size={18} className="text-rose-500" />
            {t(
              'Ishlab chiqarish jarayonidagi brak va texnologik chiqindilar',
              'Брак и технологические отходы в производстве',
              'Production Defects & Technological Waste'
            )}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {t(
              'Olingan xomashyo va tayyor mahsulot farqi avtomatik hisoblanadi; izohlanmagan qoldiq farq avtomatik brak deb yozilmaydi.',
              'Разница между сырьем и выходом рассчитывается автоматически; необъясненная разница не считается браком автоматически.',
              'Process difference is computed automatically; unexplained difference is never auto-converted to defect.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Sana', 'Дата', 'Date')}</label>
            <input
              type="date"
              value={incidentDate}
              onChange={(e) => setIncidentDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Xomashyo mahsuloti', 'Сырье', 'Raw Material')}</label>
            <select
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-bold text-slate-900 dark:text-white"
            >
              <option value="">— {t('Tanlang', 'Выберите', 'Select')} —</option>
              {products.map((p) => (
                <option key={p.id} value={p.name}>
                  {resolveLocalizedProductName({ productId: p.id, rawName: p.name, nameUz: p.nameUz, nameRu: p.nameRu, nameEn: p.nameEn, lang })}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Partiya raqami', 'Партия №', 'Batch #')}</label>
            <input
              type="text"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="B-20261201-01"
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Akt raqami (ixtiyoriy)', 'Акт №', 'Act #')}</label>
            <input
              type="text"
              value={actNumber}
              onChange={(e) => setActNumber(e.target.value)}
              placeholder="BRK-2026-..."
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t(`Ishlab chiqarishga olingan (${kgUnit})`, `Взято сырья (${kgUnit})`, `Raw Input (${kgUnit})`)}</label>
            <input
              type="number"
              step="any"
              min="0"
              value={rawInputQty}
              onChange={(e) => setRawInputQty(e.target.value)}
              placeholder="1000"
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t(`Tayyor mahsulot chiqqan (${kgUnit})`, `Готовая продукция (${kgUnit})`, `Finished Output (${kgUnit})`)}</label>
            <input
              type="number"
              step="any"
              min="0"
              value={finishedOutputQty}
              onChange={(e) => setFinishedOutputQty(e.target.value)}
              placeholder="850"
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-rose-600 mb-1">{t(`Tasdiqlangan brak (${kgUnit})`, `Подтв. брак (${kgUnit})`, `Confirmed Defect (${kgUnit})`)}</label>
            <input
              type="number"
              step="any"
              min="0"
              value={defectQty}
              onChange={(e) => setDefectQty(e.target.value)}
              placeholder="40"
              className="w-full rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-amber-600 mb-1">{t(`Texnologik chiqindi (${kgUnit})`, `Тех. отход (${kgUnit})`, `Tech Waste (${kgUnit})`)}</label>
            <input
              type="number"
              step="any"
              min="0"
              value={techWasteQty}
              onChange={(e) => setTechWasteQty(e.target.value)}
              placeholder="110"
              className="w-full rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t(`Qayta foydalaniladigan (${kgUnit})`, `Переработка (${kgUnit})`, `Rework Qty (${kgUnit})`)}</label>
            <input
              type="number"
              step="any"
              min="0"
              value={reworkQty}
              onChange={(e) => setReworkQty(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Sababi', 'Причина', 'Reason')}</label>
            <input
              type="text"
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Mas’ul xodim', 'Ответственный', 'Responsible')}</label>
            <input
              type="text"
              value={responsiblePersonName}
              onChange={(e) => setResponsiblePersonName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-500 mb-1">{t('Izoh', 'Комментарий', 'Notes')}</label>
            <input
              type="text"
              value={detailedComment}
              onChange={(e) => setDetailedComment(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Live Automatic Mass Balance & Percentage Preview */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-dark-800 text-xs">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-dark-800">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('Jami jarayon farqi', 'Общая разница', 'Process Diff')}</span>
            <span className="text-base font-black font-mono text-slate-900 dark:text-white">{balance.totalProcessDifference} {kgUnit}</span>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20">
            <span className="text-[10px] font-bold text-emerald-700 uppercase block">{t('Chiqish %', 'Выход %', 'Yield %')}</span>
            <span className="text-base font-black font-mono text-emerald-700">{balance.yieldPercent != null ? `${balance.yieldPercent}%` : '—'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20">
            <span className="text-[10px] font-bold text-rose-700 uppercase block">{t('Brak %', 'Брак %', 'Defect %')}</span>
            <span className="text-base font-black font-mono text-rose-700">{balance.defectPercent != null ? `${balance.defectPercent}%` : '—'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20">
            <span className="text-[10px] font-bold text-amber-700 uppercase block">{t('Chiqindi %', 'Тех. отход %', 'Waste %')}</span>
            <span className="text-base font-black font-mono text-amber-700">{balance.techWastePercent != null ? `${balance.techWastePercent}%` : '—'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/20">
            <span className="text-[10px] font-bold text-indigo-700 uppercase block">{t('Tasdiqlanmagan farq', 'Необъясненная разн.', 'Unexplained Diff')}</span>
            <span className="text-base font-black font-mono text-indigo-700 flex items-center gap-1">
              {Math.abs(balance.unexplainedProcessDiff) > 0.01 ? <AlertTriangle size={13} className="text-amber-500" /> : <CheckCircle2 size={13} className="text-emerald-500" />}
              {balance.unexplainedProcessDiff} {kgUnit}
            </span>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{t('Dalolatnomani saqlash', 'Сохранить акт', 'Save Record')}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
