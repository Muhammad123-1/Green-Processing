'use client'

import { useLanguage } from '@/components/providers/LanguageProvider'

export default function SupplierDebtsHeader() {
  const { formatDual } = useLanguage()
  return (
    <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl md:rounded-3xl p-4 sm:p-5 shadow-sm">
      <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white">
        {formatDual("Ta'minotchi qarzdorligi", 'Задолженность перед поставщиками', 'Supplier debts')}
      </h1>
      <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        {formatDual(
          "To'lanmagan va qisman to'langan ta'minotchilar alohida ko'rsatiladi.",
          'Неоплаченные и частично оплаченные поставщики показаны отдельно.',
          'Unpaid and partially paid suppliers are shown separately.'
        )}
      </p>
    </div>
  )
}
