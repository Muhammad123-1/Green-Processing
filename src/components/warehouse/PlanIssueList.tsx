'use client'

import { useCallback } from 'react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { materialLabel, materialName } from '@/lib/chainControl'
import { api, fmtQty, hhmm, usePolled } from '@/components/chain/chainClient'

export interface PlanIssueView {
  date: string
  hasPlan: boolean
  materials: { field: string | null; material: string; needKg: number | null; partial: boolean; issuedKg: number | null }[]
  issues: { id: string; field: string; qty: number; at: string; by: string }[]
}

/** Today's handovers made from the daily plan, newest first. */
export default function PlanIssueList({ issues }: { issues: PlanIssueView['issues'] }) {
  const { lang, formatDual } = useLanguage()
  if (!issues.length) return null
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
      <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900 dark:border-dark-750 dark:text-white sm:px-5">
        {formatDual('Bugun sexga berildi', 'Сегодня выдано в цех', 'Given to the shop today')}
      </h2>
      <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-dark-800">
        {issues.map((i) => (
          <li key={i.id} className="flex items-baseline gap-4 px-4 py-2.5 text-sm sm:px-5">
            <span className="w-12 tabular-nums text-slate-500">{hhmm(i.at)}</span>
            <span className="flex-1 font-medium text-slate-900 dark:text-white">{materialName(i.field, materialLabel(i.field), lang === 'ru')}</span>
            <span className="hidden text-slate-500 sm:inline">{i.by}</span>
            <b className="tabular-nums text-slate-900 dark:text-white">
              {fmtQty(i.qty)} {formatDual('kg', 'кг', 'kg')}
            </b>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The same list on the issues page. */
export function TodayPlanIssues() {
  const load = useCallback(() => api<PlanIssueView>('/api/production/plan-issue'), [])
  const { data } = usePolled(load, 60)
  return data ? <PlanIssueList issues={data.issues} /> : null
}
