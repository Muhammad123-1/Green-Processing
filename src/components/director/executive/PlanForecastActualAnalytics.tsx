'use client'

import React, { useState } from 'react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import PriceAnalyticsPanel from '@/components/director/executive/PriceAnalyticsPanel'
import DirectorPlanVsActualPanel from '@/components/director/executive/DirectorPlanVsActualPanel'

/**
 * Analitika. The director sees the purchase price dynamics only (the daily plan is not in the director's
 * menu; it stays in the production pages). Others who open this page also get the daily plan tab.
 */
export default function PlanForecastActualAnalytics({ role }: { role?: string }) {
  const { lang, formatDirector } = useLanguage()
  const isDirector = (role || '').toUpperCase() === 'DIRECTOR'
  const [mainView, setMainView] = useState<'dailyPlan' | 'prices'>('prices')

  if (isDirector) {
    return (
      <div className="space-y-6 max-w-[1600px] mx-auto pb-12">
        <PriceAnalyticsPanel lang={lang} allowDemo />
      </div>
    )
  }

  const viewSwitcher = (
    <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-2xl p-2 flex flex-wrap items-center gap-2 shadow-xs">
      {[
        { id: 'prices' as const, label: formatDirector('Mahsulot Narxlari Dinamikasi', 'Аналитика цен закупок', 'Purchase Price Analytics') },
        { id: 'dailyPlan' as const, label: formatDirector('Kunlik Reja', 'Дневной план', 'Daily Plan') },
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
      {mainView === 'prices' ? <PriceAnalyticsPanel lang={lang} allowDemo /> : <DirectorPlanVsActualPanel lang={lang} />}
    </div>
  )
}
