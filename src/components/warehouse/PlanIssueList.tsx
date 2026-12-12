'use client'

import { useCallback, useState } from 'react'
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { Badge } from '@/components/common/PageKit'
import { materialLabel, materialName } from '@/lib/chainControl'
import { INPUT, NOTE_RED, REJECT_LABELS, api, fmtQty, hhmm, usePolled } from '@/components/chain/chainClient'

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
    /** refused by production: its amount is no longer in the day's issue */
    rejectedAt: string | null
    rejectedBy: string | null
    rejectCategory: string | null
    rejectNote: string | null
    /** a confirmation-chain document: accepted in its own window */
    document: boolean
  }[]
}

function RejectedBadge() {
  const { formatDual } = useLanguage()
  return (
    <Badge tone="red" icon={XCircle}>
      {formatDual('Rad etildi', 'Отклонено', 'Refused')}
    </Badge>
  )
}

function RejectReason({ i }: { i: PlanIssueView['issues'][number] }) {
  const { formatDual } = useLanguage()
  if (!i.rejectedAt) return null
  const label = REJECT_LABELS[i.rejectCategory ?? '']
  return <span className="w-full text-xs text-red-700 dark:text-red-400">{[label && formatDual(label[0], label[1]), i.rejectNote].filter(Boolean).join(': ')}</span>
}

const qtyClass = (i: PlanIssueView['issues'][number]) => `tabular-nums ${i.rejectedAt ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`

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
            <b className={qtyClass(i)}>
              {fmtQty(i.qty)} {formatDual('kg', 'кг', 'kg')}
            </b>
            <span className="flex w-full items-center justify-end gap-2 sm:w-56">
              {(i.confirmedAt || i.rejectedAt) && (
                <span className="truncate text-xs text-slate-500">
                  {i.confirmedBy ?? i.rejectedBy} {hhmm((i.confirmedAt ?? i.rejectedAt)!)}
                </span>
              )}
              {i.rejectedAt ? <RejectedBadge /> : <ConfirmBadge confirmed={Boolean(i.confirmedAt)} />}
            </span>
            <RejectReason i={i} />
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
  const [refusing, setRefusing] = useState<string | null>(null)
  if (!data) return error ? <div className={NOTE_RED}>{error}</div> : null
  const own = data.issues.filter((i) => !i.document)
  if (!own.length) return null
  const open = own.filter((i) => !i.confirmedAt && !i.rejectedAt)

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
        {[...open, ...own.filter((i) => !open.includes(i))].map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm sm:px-5">
            <span className="min-w-12 tabular-nums text-slate-500">
              {i.date !== data.date && `${dm(i.date)} `}
              {hhmm(i.at)}
            </span>
            <span className="flex-1 font-medium text-slate-900 dark:text-white">{materialName(i.field, materialLabel(i.field), lang === 'ru')}</span>
            <span className="hidden text-slate-500 sm:inline">{i.by}</span>
            <b className={qtyClass(i)}>
              {fmtQty(i.qty)} {formatDual('kg', 'кг', 'kg')}
            </b>
            <span className="flex w-full justify-end gap-2 sm:w-64">
              {i.rejectedAt ? (
                <RejectedBadge />
              ) : i.confirmedAt ? (
                <ConfirmBadge confirmed />
              ) : (
                <>
                  <button type="button" disabled={busy != null} onClick={() => confirm([i], i.id)} className={button}>
                    {busy === i.id ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                    {formatDual('Tasdiqlash', 'Подтвердить', 'Confirm')}
                  </button>
                  <button
                    type="button"
                    disabled={busy != null}
                    onClick={() => setRefusing(refusing === i.id ? null : i.id)}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    <XCircle size={15} /> {formatDual('Rad etish', 'Отклонить', 'Refuse')}
                  </button>
                </>
              )}
            </span>
            <RejectReason i={i} />
            {refusing === i.id && !i.rejectedAt && !i.confirmedAt && (
              <RefuseForm
                issue={i}
                onDone={async () => {
                  setRefusing(null)
                  await reload()
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function RefuseForm({ issue, onDone }: { issue: PlanIssueView['issues'][number]; onDone: () => Promise<void> }) {
  const { formatDual } = useLanguage()
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const ready = Boolean(category) && (category !== 'OTHER' || Boolean(note.trim()))
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || saving) return
    setSaving(true)
    try {
      await api('/api/production/plan-issue', { date: issue.date, id: issue.id, reject: { category, note } }, { method: 'PATCH' })
      toast.success(formatDual('Rad etildi, skladga xabar yuborildi', 'Отклонено, склад уведомлён', 'Refused, the warehouse was told'))
    } catch (err: any) {
      toast.error(err.message)
    }
    await onDone()
  }
  return (
    <form onSubmit={send} className="w-full space-y-3 rounded-lg border border-red-200 bg-red-50/60 p-3 dark:border-red-900/50 dark:bg-red-950/20">
      <p className="text-sm font-medium text-slate-900 dark:text-white">{formatDual('Nega rad etyapsiz?', 'Почему отклоняете?', 'Why are you refusing?')}</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(REJECT_LABELS).map(([k, [uz, ru]]) => (
          <button
            key={k}
            type="button"
            aria-pressed={category === k}
            onClick={() => setCategory(k)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${category === k ? 'border-red-600 bg-red-600 text-white' : 'border-slate-200 bg-white text-slate-700 dark:border-dark-700 dark:bg-dark-850 dark:text-slate-200'}`}
          >
            {formatDual(uz, ru)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          className={`${INPUT} min-w-48 flex-1`}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          placeholder={category === 'OTHER' ? formatDual('Sababini yozing', 'Напишите причину', 'Write the reason') : formatDual('Izoh, masalan: 40 kg keldi', 'Комментарий, например: пришло 40 кг', 'Note, e.g. 40 kg arrived')}
        />
        <button disabled={!ready || saving} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
          {saving && <Loader2 size={15} className="animate-spin" />}
          {formatDual('Rad etishni yuborish', 'Отправить отказ', 'Send refusal')}
        </button>
      </div>
    </form>
  )
}
