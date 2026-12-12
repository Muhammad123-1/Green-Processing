'use client'

import { useCallback, useState } from 'react'
import { CheckCircle2, Clock, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { Badge } from '@/components/common/PageKit'
import { materialLabel, materialName } from '@/lib/chainControl'
import { NOTE_RED, api, fmtQty, hhmm, usePolled } from '@/components/chain/chainClient'

export interface PlanIssueView {
  date: string
  hasPlan: boolean
  materials: { field: string | null; material: string; needKg: number | null; partial: boolean; issuedKg: number | null }[]
  issues: {
    id: string
    date: string
    field: string
    qty: number
    at: string
    by: string
    /** null = production has not confirmed it yet */
    confirmedAt: string | null
    confirmedBy: string | null
    /** a confirmation-chain document: accepted in its own window */
    document: boolean
  }[]
}

/** Red until production confirms, green afterwards. */
export function ConfirmBadge({ confirmed }: { confirmed: boolean }) {
  const { formatDual } = useLanguage()
  return confirmed ? (
    <Badge tone="emerald" icon={CheckCircle2}>
      {formatDual('Tasdiqlandi', 'Подтверждено', 'Confirmed')}
    </Badge>
  ) : (
    <Badge tone="red" icon={Clock}>
      {formatDual('Tasdiqlanmagan', 'Не подтверждено', 'Not confirmed')}
    </Badge>
  )
}

const dm = (date: string) => date.slice(5).split('-').reverse().join('.')

/** Today's handovers made from the daily plan, newest first. */
export default function PlanIssueList({ issues, today }: { issues: PlanIssueView['issues']; today: string }) {
  const { lang, formatDual } = useLanguage()
  if (!issues.length) return null
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
      <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900 dark:border-dark-750 dark:text-white sm:px-5">
        {formatDual('Bugun sexga berildi', 'Сегодня выдано в цех', 'Given to the shop today')}
      </h2>
      <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-dark-800">
        {issues.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-sm sm:px-5">
            <span className="min-w-12 tabular-nums text-slate-500">
              {i.date !== today && `${dm(i.date)} `}
              {hhmm(i.at)}
            </span>
            <span className="flex-1 font-medium text-slate-900 dark:text-white">{materialName(i.field, materialLabel(i.field), lang === 'ru')}</span>
            <span className="hidden text-slate-500 sm:inline">{i.by}</span>
            <b className="tabular-nums text-slate-900 dark:text-white">
              {fmtQty(i.qty)} {formatDual('kg', 'кг', 'kg')}
            </b>
            <span className="flex w-full items-center justify-end gap-2 sm:w-56">
              {i.confirmedAt && (
                <span className="truncate text-xs text-slate-500">
                  {i.confirmedBy} {hhmm(i.confirmedAt)}
                </span>
              )}
              <ConfirmBadge confirmed={Boolean(i.confirmedAt)} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The same list on the issues page. */
export function TodayPlanIssues() {
  const load = useCallback(() => api<PlanIssueView>('/api/production/plan-issue'), [])
  const { data } = usePolled(load, 30)
  return data ? <PlanIssueList issues={data.issues} today={data.date} /> : null
}

/** On production's daily plan: what the warehouse says it gave, waiting for «Tasdiqlash». */
export function PlanIssueConfirm() {
  const { lang, formatDual } = useLanguage()
  const load = useCallback(() => api<PlanIssueView>('/api/production/plan-issue'), [])
  const { data, error, reload } = usePolled(load, 30)
  const [busy, setBusy] = useState<string | null>(null)
  if (!data) return error ? <div className={NOTE_RED}>{error}</div> : null
  const own = data.issues.filter((i) => !i.document)
  if (!own.length) return null
  const open = own.filter((i) => !i.confirmedAt)

  const confirm = async (rows: PlanIssueView['issues'], id: string) => {
    if (busy) return
    setBusy(id)
    try {
      for (const date of new Set(rows.map((r) => r.date))) {
        await api('/api/production/plan-issue', { date, ids: rows.filter((r) => r.date === date).map((r) => r.id) }, { method: 'PATCH' })
      }
      toast.success(formatDual('Tasdiqlandi', 'Подтверждено', 'Confirmed'))
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      await reload()
      setBusy(null)
    }
  }
  const button = 'inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50'

  return (
    <section className={`overflow-hidden rounded-xl border bg-white shadow-sm dark:bg-dark-900 ${open.length ? 'border-red-300 dark:border-red-900/60' : 'border-slate-200 dark:border-dark-750'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-dark-750 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{formatDual('Skladdan berildi', 'Выдано со склада', 'Given by the warehouse')}</h2>
        {open.length > 1 && (
          <button type="button" disabled={busy != null} onClick={() => confirm(open, 'all')} className={button}>
            {busy === 'all' ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
            {formatDual(`Hammasini tasdiqlash (${open.length})`, `Подтвердить все (${open.length})`, `Confirm all (${open.length})`)}
          </button>
        )}
      </div>
      <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-dark-800">
        {[...open, ...own.filter((i) => i.confirmedAt)].map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm sm:px-5">
            <span className="min-w-12 tabular-nums text-slate-500">
              {i.date !== data.date && `${dm(i.date)} `}
              {hhmm(i.at)}
            </span>
            <span className="flex-1 font-medium text-slate-900 dark:text-white">{materialName(i.field, materialLabel(i.field), lang === 'ru')}</span>
            <span className="hidden text-slate-500 sm:inline">{i.by}</span>
            <b className="tabular-nums text-slate-900 dark:text-white">
              {fmtQty(i.qty)} {formatDual('kg', 'кг', 'kg')}
            </b>
            <span className="flex w-full justify-end sm:w-40">
              {i.confirmedAt ? (
                <ConfirmBadge confirmed />
              ) : (
                <button type="button" disabled={busy != null} onClick={() => confirm([i], i.id)} className={button}>
                  {busy === i.id ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                  {formatDual('Tasdiqlash', 'Подтвердить', 'Confirm')}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
