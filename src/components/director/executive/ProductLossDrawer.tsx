'use client'

import React from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Truck,
  Factory,
  Warehouse,
  ArrowRight,
  ShieldCheck,
  Calculator,
  Clock,
} from 'lucide-react'
import { ProductBalanceItem } from './ProductBalanceTable'
import { translateProductName } from '@/lib/directorLocalization'
import { localizeUnit } from '@/lib/units'

interface Props {
  product: ProductBalanceItem | null
  onClose: () => void
  onViewJournal: (productName: string, stage?: string, wastageType?: string) => void
  lang: string
}

export default function ProductLossDrawer({
  product,
  onClose,
  onViewJournal,
  lang,
}: Props) {
  if (!product) return null

  const { incoming, processing, storage, finalQc } = product.stages

  const topIncomingReasons = Object.entries(incoming.reasons).sort((a, b) => b[1] - a[1])
  const topIncomingSuppliers = Object.entries(incoming.suppliers).sort((a, b) => b[1] - a[1])
  const topProcessingReasons = Object.entries(processing.reasons).sort((a, b) => b[1] - a[1])
  const topStorageReasons = Object.entries(storage.reasons).sort((a, b) => b[1] - a[1])

  const yieldPct = product.productionYieldPercent ?? product.yieldPercent
  const uLabel = localizeUnit(product.unit || 'kg', lang)
  const kgLabel = localizeUnit('kg', lang)

  const drawerContent = (
    <div className="fixed inset-0 z-[130] flex items-center justify-end bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-enter">
      <div className="w-full sm:max-w-2xl h-full sm:h-[94vh] bg-white dark:bg-dark-900 sm:rounded-3xl border border-slate-200 dark:border-dark-750 shadow-2xl flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-dark-750 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-dark-850/60">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              {lang === 'ru' ? 'Полная история продукта, контроль качества и остатки' : lang === 'en' ? 'Full product lifecycle, quality control & stock' : "Mahsulotning to'liq tarixi, sifat nazorati va saqlash sabablari"}
            </span>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 mt-0.5">
              <span>{translateProductName(product.productName, lang)}</span>
              <span className="text-xs px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 font-bold">
                {uLabel}
              </span>
            </h2>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-dark-750 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Overview Stats Bar */}
        <div className="grid grid-cols-5 p-3.5 bg-slate-100/60 dark:bg-dark-800/40 border-b border-slate-200 dark:border-dark-750 text-center text-xs">
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold">{lang === 'ru' ? 'Принято' : lang === 'en' ? 'Incoming' : 'Qabul kirim'}</span>
            <b className="font-mono text-slate-900 dark:text-white">{product.inflowKg?.toLocaleString() ?? '—'} {uLabel}</b>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold">{lang === 'ru' ? 'Расход в цех' : lang === 'en' ? 'Workshop use' : 'Sexga sarf'}</span>
            <b className="font-mono text-blue-600 dark:text-blue-400">{product.consumedKg?.toLocaleString() ?? '—'} {uLabel}</b>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold">{lang === 'ru' ? 'Выпуск ГП' : lang === 'en' ? 'Output FG' : 'Tayyor chiqim'}</span>
            <b className="font-mono text-emerald-600 dark:text-emerald-400">{product.outputKg?.toLocaleString() ?? '—'} {uLabel}</b>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold">{lang === 'ru' ? 'Факт брак' : lang === 'en' ? 'Actual defect' : 'Haqiqiy brak'}</span>
            <b className="font-mono text-rose-600 dark:text-rose-400">{product.actualDefectKg.toLocaleString()} {uLabel}</b>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold">{lang === 'ru' ? 'Остаток' : lang === 'en' ? 'Stock' : 'Joriy qoldiq'}</span>
            <b className="font-mono text-indigo-600 dark:text-indigo-400">{product.currentStockKg?.toLocaleString() ?? '—'} {uLabel}</b>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
          {product.auditIssues && product.auditIssues.length > 0 && <details className="rounded-xl border border-amber-300 p-3 text-xs"><summary className="cursor-pointer font-bold">Ma’lumotlar auditi ({product.auditIssues.length})</summary>{product.auditIssues.map((issue, index) => <p key={index} className="py-1">{issue.code} · {issue.date} · {issue.message} {issue.difference !== undefined ? `Farq: ${issue.difference}` : ''}</p>)}</details>}
          {/* Requirement 3, 4 & 5: Inventory Normalization, Stock Coverage & Production Yield Formulas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Card A: Inventory Normalization & Coverage */}
            <div className="bg-indigo-50/60 dark:bg-indigo-950/20 p-3.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-800/40 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-black text-indigo-900 dark:text-indigo-300 uppercase tracking-wide text-[11px]">
                <Clock size={14} />
                <span>{lang === 'ru' ? 'Нормативы хранения и покрытие' : lang === 'en' ? 'Storage norms & coverage' : "Saqlash me'yori va qoplash muddati"}</span>
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Макс. срок хранения:' : lang === 'en' ? 'Max storage period:' : 'Maksimal saqlash muddati:'}</span>
                  <b className="text-slate-900 dark:text-white">
                    {product.approvedMaxStorageDays
                      ? `${product.approvedMaxStorageDays} ${lang === 'ru' ? 'дн.' : lang === 'en' ? 'days' : 'kun'}`
                      : (lang === 'ru' ? 'Не задан' : lang === 'en' ? 'Not set' : 'Kiritilmagan')}
                  </b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Ср. дневной расход:' : lang === 'en' ? 'Avg daily usage:' : "Kunlik o'rtacha sarf:"}</span>
                  <b className="font-mono text-slate-900 dark:text-white">
                    {product.avgDailyConsumptionKg !== null && product.avgDailyConsumptionKg !== undefined
                      ? `${product.avgDailyConsumptionKg.toLocaleString()} ${uLabel}/${lang === 'ru' ? 'день' : lang === 'en' ? 'day' : 'kun'}`
                      : '—'}
                  </b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Ср. недельный расход:' : lang === 'en' ? 'Avg weekly usage:' : "Haftalik o'rtacha sarf:"}</span>
                  <b className="font-mono text-slate-900 dark:text-white">
                    {product.avgWeeklyConsumptionKg !== null && product.avgWeeklyConsumptionKg !== undefined
                      ? `${product.avgWeeklyConsumptionKg.toLocaleString()} ${uLabel}/${lang === 'ru' ? 'нед.' : lang === 'en' ? 'week' : 'hafta'}`
                      : '—'}
                  </b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Макс. рекомендуемый запас:' : lang === 'en' ? 'Max recommended stock:' : 'Tavsiya etilgan eng ko‘p zaxira:'}</span>
                  <b className="font-mono text-indigo-700 dark:text-indigo-300">
                    {product.maxRecommendedInventoryKg !== null && product.maxRecommendedInventoryKg !== undefined
                      ? `${product.maxRecommendedInventoryKg.toLocaleString()} ${uLabel}`
                      : '—'}
                  </b>
                </div>
                <div className="flex justify-between pt-1 border-t border-indigo-200/60 dark:border-indigo-800/40">
                  <span className="text-slate-600 dark:text-slate-300 font-bold">
                    {lang === 'ru' ? 'Запаса хватит на:' : lang === 'en' ? 'Stock lasts for:' : 'Zaxira yetish muddati:'}
                  </span>
                  <b className="font-mono text-emerald-700 dark:text-emerald-300">
                    {product.stockCoverageDays !== null && product.stockCoverageDays !== undefined
                      ? `${product.stockCoverageDays} ${lang === 'ru' ? 'дн.' : lang === 'en' ? 'days' : 'kun'} (${product.stockCoverageWeeks ?? '—'} ${lang === 'ru' ? 'нед.' : lang === 'en' ? 'wks' : 'hafta'})`
                      : (lang === 'ru' ? 'Пока нет расхода' : lang === 'en' ? 'No consumption yet' : 'Hozircha sarf yo‘q')}
                  </b>
                </div>
              </div>
            </div>

            {/* Card B: Production Yield vs Stock-Relative Output */}
            <div className="bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/40 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-black text-emerald-900 dark:text-emerald-300 uppercase tracking-wide text-[11px]">
                <Calculator size={14} />
                <span>{lang === 'ru' ? 'Выход продукции из сырья' : lang === 'en' ? 'Production yield' : 'Sexda mahsulot chiqishi va unumdorlik'}</span>
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Начальный остаток:' : lang === 'en' ? 'Opening balance:' : "Boshlang'ich qoldiq:"}</span>
                  <b className="font-mono text-slate-900 dark:text-white">{product.openingStockKg?.toLocaleString() ?? '—'} {uLabel}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Всего доступно сырья:' : lang === 'en' ? 'Total available raw:' : 'Jami mavjud xomashyo:'}</span>
                  <b className="font-mono text-slate-900 dark:text-white">
                    {product.totalAvailableRawKg?.toLocaleString() ?? '—'} {uLabel}
                  </b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'ru' ? 'Выход к общему запасу:' : lang === 'en' ? 'Yield vs total stock:' : 'Jami zaxiraga nisbatan chiqish:'}</span>
                  <b className="font-mono text-indigo-700 dark:text-indigo-300">
                    {product.stockRelativeOutputPercent !== null && product.stockRelativeOutputPercent !== undefined
                      ? `${product.stockRelativeOutputPercent}%`
                      : '—'}
                  </b>
                </div>
                <div className="flex justify-between pt-1 border-t border-emerald-200/60 dark:border-emerald-800/40">
                  <span className="text-slate-600 dark:text-slate-300 font-bold">
                    {lang === 'ru' ? 'Выход из расхода (эффективность):' : lang === 'en' ? 'Yield from usage:' : 'Xomashyodan chiqish (unumdorlik):'}
                  </span>
                  <b className="font-mono text-emerald-700 dark:text-emerald-300">
                    {yieldPct !== null && yieldPct !== undefined ? `${yieldPct}%` : '—'}
                  </b>
                </div>
              </div>
            </div>
          </div>

          {/* Stage A: INCOMING */}
          <div className="bg-slate-50 dark:bg-dark-850/50 p-4 rounded-2xl border border-slate-200 dark:border-dark-750 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                  <Truck size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    {lang === 'ru' ? 'Этап A (INCOMING) — Входной контроль сырья' : lang === 'en' ? 'Stage A (INCOMING) — Incoming quality control' : 'Bosqich A (INCOMING) — Kiruvchi xomashyo sifat nazorati'}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ru' ? 'Отбраковка при приёмке (не поступает на склад)' : lang === 'en' ? 'Rejected on arrival (excluded from stock)' : "Qabulda rad etilgan brak (foydalanish zaxirasiga kirmaydi)"}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-sm font-black text-rose-600 dark:text-rose-400 block">
                  {incoming.defectKg.toLocaleString()} {kgLabel}
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  {product.inflowKg !== null && product.inflowKg + incoming.defectKg > 0
                    ? `${((incoming.defectKg / (product.inflowKg + incoming.defectKg)) * 100).toFixed(2)}%`
                    : '—'}
                </span>
              </div>
            </div>

            {topIncomingSuppliers.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-dark-750">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                  {lang === 'ru' ? 'Поставщики с наибольшим браком:' : lang === 'en' ? 'Suppliers with the most defects:' : "Brak aniqlangan ta'minotchilar:"}
                </span>
                <div className="space-y-1">
                  {topIncomingSuppliers.slice(0, 3).map(([supName, kg]) => (
                    <div key={supName} className="flex items-center justify-between text-xs py-0.5">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">{supName}</span>
                      <b className="font-mono text-rose-600">{kg.toLocaleString()} {kgLabel}</b>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {topIncomingReasons.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-dark-750">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                  {lang === 'ru' ? 'Причины отбраковки:' : lang === 'en' ? 'Rejection reasons:' : 'Rad etish / brak sabablari:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {topIncomingReasons.slice(0, 4).map(([reason, kg]) => (
                    <span
                      key={reason}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {reason}: <b className="text-rose-600 font-mono">{kg.toLocaleString()} {kgLabel}</b>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <button
              onClick={() => {
                onClose()
                onViewJournal(product.productName, 'INCOMING', 'ACTUAL_DEFECT')
              }}
              className="text-[11px] font-bold text-blue-700 dark:text-blue-300 hover:underline"
            >
              {lang === 'ru' ? 'Смотреть акты отбраковки при приёмке →' : lang === 'en' ? 'View intake rejection acts →' : 'Qabul rad etish aktlarini ko‘rish →'}
            </button>
          </div>

          {/* Stage B: PROCESSING */}
          <div className="bg-slate-50 dark:bg-dark-850/50 p-4 rounded-2xl border border-slate-200 dark:border-dark-750 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                  <Factory size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    {lang === 'ru' ? 'Этап B (PROCESSING) — Переработка и производство' : lang === 'en' ? 'Stage B (PROCESSING) — Sorting, washing & production' : 'Bosqich B (PROCESSING) — Saralash, yuvish, kesish va ishlab chiqarish'}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ru'
                      ? 'Технологические отходы отдельно от фактического брака'
                      : lang === 'en' ? 'Technological waste kept separate from actual defects' : "Tabiiy texnologik chiqindi haqiqiy brakdan alohida hisoblanadi"}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-amber-600 block">
                  {lang === 'ru' ? 'Естест. отходы:' : lang === 'en' ? 'Tech waste:' : 'Tabiiy tex. chiqindi:'} {processing.techWasteKg == null ? '—' : `${processing.techWasteKg.toLocaleString()} ${kgLabel}`}
                </span>
                <span className="text-xs font-black text-rose-600 block mt-0.5">
                  {lang === 'ru' ? 'Факт. брак цеха:' : lang === 'en' ? 'Workshop defect:' : 'Haqiqiy sex braki:'} {processing.defectKg.toLocaleString()} {kgLabel}
                </span>
              </div>
            </div>

            {topProcessingReasons.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-dark-750">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                  {lang === 'ru' ? 'Причины в цехе:' : lang === 'en' ? 'Workshop reasons:' : 'Qayd etilgan sabablar:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {topProcessingReasons.map(([reason, kg]) => (
                    <span
                      key={reason}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {reason}: <b className="text-amber-600 font-mono">{kg.toLocaleString()} {kgLabel}</b>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <button
              onClick={() => {
                onClose()
                onViewJournal(product.productName, 'PROCESSING')
              }}
              className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline"
            >
              {lang === 'ru' ? 'Смотреть акты переработки →' : lang === 'en' ? 'View processing acts →' : 'Ishlov berish aktlarini ko‘rish →'}
            </button>
          </div>

          {/* Stage C: STORAGE */}
          <div className="bg-slate-50 dark:bg-dark-850/50 p-4 rounded-2xl border border-slate-200 dark:border-dark-750 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                  <Warehouse size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    {lang === 'ru' ? 'Этап C (STORAGE) — Хранение на складе' : lang === 'en' ? 'Stage C (STORAGE) — Warehouse storage quality control' : 'Bosqich C (STORAGE) — Omborda saqlash sifat nazorati'}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ru'
                      ? 'Порча при хранении, нарушение температуры или истечение срока'
                      : lang === 'en' ? 'Spoilage in storage, temperature breach or expiry' : 'Saqlash muddati o‘tishi, harorat buzilishi yoki ombordagi buzilishlar'}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-sm font-black text-indigo-600 dark:text-indigo-400 block">
                  {storage.defectKg.toLocaleString()} {kgLabel}
                </span>
              </div>
            </div>

            {topStorageReasons.length > 0 ? (
              <div className="pt-2 border-t border-slate-200 dark:border-dark-750">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                  {lang === 'ru' ? 'Факторы хранения:' : lang === 'en' ? 'Storage factors:' : 'Saqlashdagi sabablar:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {topStorageReasons.map(([reason, kg]) => (
                    <span
                      key={reason}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-dark-800 border border-slate-200 dark:border-dark-700 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {reason}: <b className="text-indigo-600 font-mono">{kg.toLocaleString()} {kgLabel}</b>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-slate-400 italic">
                {lang === 'ru' ? 'Потерь на складе не зафиксировано' : lang === 'en' ? 'No storage losses recorded' : 'Omborda buzilish qayd etilmagan'}
              </div>
            )}
            <button
              onClick={() => {
                onClose()
                onViewJournal(product.productName, 'STORAGE', 'ACTUAL_DEFECT')
              }}
              className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline"
            >
              {lang === 'ru' ? 'Смотреть складские акты →' : lang === 'en' ? 'View warehouse acts →' : 'Ombor aktlarini ko‘rish →'}
            </button>
          </div>

          {/* Stage D: FINAL QUALITY CONTROL BEFORE DISPATCH */}
          <div className="bg-slate-50 dark:bg-dark-850/50 p-4 rounded-2xl border border-slate-200 dark:border-dark-750 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    {lang === 'ru' ? 'Этап D (FINAL QC) — Финальный контроль перед отгрузкой' : lang === 'en' ? 'Stage D (FINAL QC) — Pre-dispatch quality control' : 'Bosqich D (FINAL QC) — Mijozga jo‘natishdan oldingi yakuniy sifat nazorati'}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'ru'
                      ? 'Проверка готовой продукции перед отправкой клиенту'
                      : lang === 'en' ? 'Finished goods check before shipping to the customer' : 'Tayyor mahsulotni mijozga yuklashdan oldingi tekshiruv va ruxsat'}
                  </p>
                </div>
              </div>
              <div className="text-right text-xs">
                <span className="font-black text-emerald-600 dark:text-emerald-400 block">
                  {lang === 'ru' ? 'Утверждено:' : lang === 'en' ? 'Approved:' : 'Tasdiqlangan:'} {(finalQc?.approvedKg ?? product.outputKg)?.toLocaleString() ?? '—'} {kgLabel}
                </span>
                {(finalQc?.rejectedKg || 0) > 0 && (
                  <span className="font-bold text-rose-600 block">
                    {lang === 'ru' ? 'Возврат:' : lang === 'en' ? 'Returned:' : 'Jo‘natishdan qaytarilgan:'} {finalQc?.rejectedKg.toLocaleString()} {kgLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Drawer Footer Action */}
        <div className="p-4 border-t border-slate-200 dark:border-dark-750 bg-slate-50/80 dark:bg-dark-850/80 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ru' ? 'Перейти к первичным актам и доказательствам:' : lang === 'en' ? 'Inspect primary acts and evidence:' : 'Birlamchi dalolatnomalar, javobgarlar va foto-dalillar:'}
          </span>
          <button
            onClick={() => {
              onClose()
              onViewJournal(product.productName)
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/20"
          >
            <span>{lang === 'ru' ? 'Журнал актов (Layer 3–4)' : lang === 'en' ? 'Audit Journal (Layer 3–4)' : 'Audit Jurnali (Layer 3–4)'}</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent
}
