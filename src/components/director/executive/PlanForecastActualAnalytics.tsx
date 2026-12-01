'use client'

import React, { useState } from 'react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import PriceAnalyticsPanel from '@/components/director/executive/PriceAnalyticsPanel'
import DirectorPlanVsActualPanel from '@/components/director/executive/DirectorPlanVsActualPanel'

export default function PlanForecastActualAnalytics() {
  const { lang, formatDirector } = useLanguage()
  const [mainView, setMainView] = useState<'dailyPlan' | 'prices'>('dailyPlan')

  const viewSwitcher = (
    <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-2xl p-2 flex flex-wrap items-center gap-2 shadow-xs">
      {[
        { id: 'dailyPlan' as const, label: formatDirector('Kunlik Reja vs Haqiqiy', 'План vs Факт (Производство)', 'Production Plan vs Actual') },
        { id: 'prices' as const, label: formatDirector('Mahsulot Narxlari Dinamikasi', 'Аналитика цен закупок', 'Purchase Price Analytics') },
      ].map((v) => (
        <button
          key={v.id}
          type="button"
          onClick={() => setMainView(v.id)}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            mainView === v.id
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-dark-800'
          }`}
        >
          {v.label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-12">
      {viewSwitcher}
      {mainView === 'prices' ? (
        <PriceAnalyticsPanel lang={lang} />
      ) : (
        <DirectorPlanVsActualPanel lang={lang} />
      )}
    </div>
  )
}
