'use client'

import React, { useState } from 'react'
import { SanPiNHeader } from '@/components/degustatsiya/SanPiNHeader'
import { BrakerageJournal, FoodSampleJournal } from '@/components/degustatsiya/journal/journals'
import { useLanguage } from '@/components/providers/LanguageProvider'

interface Props {
  userRole?: string
  userName?: string
}

export default function DegustatsiyaContent(_props: Props) {
  const { formatDual } = useLanguage()
  const [tab, setTab] = useState<'brakerage' | 'sample'>('brakerage')
  const tabs = [
    { key: 'brakerage' as const, label: formatDual('Brakeraj jurnali', 'Журнал бракеража', 'Brakerage') },
    { key: 'sample' as const, label: formatDual('Sutkalik sinama', 'Суточная проба', 'Daily samples') },
  ]
  return (
    <div className="pb-12">
      <SanPiNHeader activeTab="degustatsiya" />
      <div role="tablist" className="no-print max-w-5xl mx-auto mb-6 inline-flex rounded-lg border-2 border-slate-300 dark:border-slate-600 overflow-hidden">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-12 px-6 text-lg font-semibold cursor-pointer ${
              tab === t.key ? 'bg-emerald-700 text-white' : 'bg-white text-slate-900 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'brakerage' ? <BrakerageJournal /> : <FoodSampleJournal />}
    </div>
  )
}
