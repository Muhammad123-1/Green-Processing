'use client'

/**
 * "Chop etish" window of the medosmotr sheet: the nurse picks which statuses and department to print
 * (overdue, due soon, green, no date), then ticks the employees she needs; only the ticked ones are printed.
 * Nobody is ticked when the window opens, so a tick always means "print this person".
 */
import React, { useEffect, useMemo, useState } from 'react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { btn } from '@/components/degustatsiya/journal/JournalPage'
import type { MedicalExamStatus } from '@/lib/medicalExamStatus'
import type { MedicalExamRow } from './MedicalExamContent'

const STATUS_ORDER: MedicalExamStatus[] = ['EXPIRED', 'RED', 'GREEN', 'NO_DATE']
const SWATCH: Record<MedicalExamStatus, string> = {
  EXPIRED: 'bg-red-600',
  RED: 'bg-red-200 border border-red-400',
  GREEN: 'bg-emerald-500',
  NO_DATE: 'bg-slate-300',
}

const inputCls =
  'min-h-9 px-3 py-2 rounded-lg border border-slate-400 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-600'

export default function MedicalPrintDialog({
  open,
  onClose,
  departments,
  initialDepartment,
  initialStatuses,
  label,
  onPrint,
}: {
  open: boolean
  onClose: () => void
  departments: string[]
  initialDepartment: string
  initialStatuses: MedicalExamStatus[]
  label: Record<MedicalExamStatus, string>
  /** rows in list order, the statuses chosen and the department ('ALL' = every one) */
  onPrint: (rows: MedicalExamRow[], statuses: MedicalExamStatus[], department: string) => void
}) {
  const { formatDual: t } = useLanguage()
  const [all, setAll] = useState<MedicalExamRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statuses, setStatuses] = useState<Set<MedicalExamStatus>>(new Set(initialStatuses))
  const [department, setDepartment] = useState(initialDepartment)
  const [search, setSearch] = useState('')
  /** employees the nurse ticked; only they are printed */
  const [picked, setPicked] = useState<Set<number>>(new Set())

  // every employee once per opening; statuses and department are filtered here
  useEffect(() => {
    if (!open) return
    setStatuses(new Set(initialStatuses))
    setDepartment(initialDepartment)
    setSearch('')
    setPicked(new Set())
    let alive = true
    setLoading(true)
    setError(null)
    fetch('/api/medosmotr?status=ALL&department=ALL', { cache: 'no-store' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!alive) return
        if (!ok || !j.success) throw new Error(j.error || '')
        setAll(j.items || [])
      })
      .catch((e) => alive && setError(t("Ro'yxatni yuklab bo'lmadi", 'Не удалось загрузить', 'Could not load') + (e?.message ? `: ${e.message}` : '')))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const inDept = useMemo(() => all.filter((r) => department === 'ALL' || r.department === department), [all, department])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const r of inDept) c[r.status] = (c[r.status] || 0) + 1
    return c
  }, [inDept])
  const candidates = useMemo(() => inDept.filter((r) => statuses.has(r.status)), [inDept, statuses])
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? candidates.filter((r) => r.fullName.toLowerCase().includes(q) || (r.position || '').toLowerCase().includes(q)) : candidates
  }, [candidates, search])
  const chosen = useMemo(() => candidates.filter((r) => picked.has(r.id)), [candidates, picked])

  if (!open) return null

  const toggleStatus = (s: MedicalExamStatus) =>
    setStatuses((prev) => {
      const next = new Set(prev)
      if (next.has(s)) next.delete(s)
      else next.add(s)
      return next
    })
  const toggleOne = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const setVisible = (on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev)
      for (const r of visible) {
        if (on) next.add(r.id)
        else next.delete(r.id)
      }
      return next
    })
  const human = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '—')

  return (
    <div className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="medos-print-title" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white text-slate-900 shadow-xl dark:bg-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div>
            <h2 id="medos-print-title" className="text-lg font-bold">{t("Qaysi xodimlarni chop etish?", 'Кого распечатать?', 'Who to print?')}</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {t("Holat va bo'linmani tanlang, so'ng chop etiladigan xodimlarni belgilang. Faqat belgilanganlar chop etiladi.", 'Выберите статус и подразделение, затем отметьте, кого печатать. Печатаются только отмеченные.', 'Pick statuses and department, then tick whom to print. Only ticked people are printed.')}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t('Yopish', 'Закрыть', 'Close')}>
            ×
          </button>
        </div>

        <div className="space-y-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex flex-wrap gap-2">
            {STATUS_ORDER.map((s) => (
              <label
                key={s}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${
                  statuses.has(s) ? 'border-slate-900 bg-slate-50 dark:border-white dark:bg-slate-800' : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                <input type="checkbox" checked={statuses.has(s)} onChange={() => toggleStatus(s)} className="h-4 w-4 accent-emerald-700" />
                <span className={`inline-block h-3 w-3 rounded-sm ${SWATCH[s]}`} />
                {label[s]}
                <span className="font-normal text-slate-500">({counts[s] || 0})</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className={inputCls} aria-label={t("Bo'linma", 'Подразделение', 'Department')}>
              <option value="ALL">{t("Barcha bo'limlar", 'Все подразделения', 'All departments')}</option>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Ro'yxatdan ism bo'yicha qidirish", 'Поиск по имени', 'Search by name')} className={`${inputCls} min-w-[12rem] flex-1`} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 pt-3 text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            {t('Tanlangan', 'Выбрано', 'Selected')}: <b className="text-slate-900 dark:text-white">{chosen.length}</b> / {candidates.length}
          </span>
          <span className="flex gap-2">
            <button type="button" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400" onClick={() => setVisible(true)} disabled={!visible.length}>
              {t('Hammasini belgilash', 'Отметить всех', 'Tick all')}
            </button>
            <span className="text-slate-300">|</span>
            <button type="button" className="font-semibold text-slate-600 hover:underline dark:text-slate-300" onClick={() => setVisible(false)} disabled={!visible.length}>
              {t('Hammasini olib tashlash', 'Снять все', 'Untick all')}
            </button>
          </span>
        </div>

        <div className="min-h-[10rem] flex-1 overflow-y-auto px-5 py-2">
          {loading ? (
            <p className="py-6 text-center text-slate-500">{t('Yuklanmoqda…', 'Загрузка…', 'Loading…')}</p>
          ) : error ? (
            <p role="alert" className="py-6 text-center text-red-700">{error}</p>
          ) : !visible.length ? (
            <p className="py-6 text-center text-slate-500">{t("Tanlangan holatda xodim yo'q", 'Нет сотрудников с выбранным статусом', 'No employees with the chosen status')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.map((r) => (
                <li key={r.id}>
                  <label className={`flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 ${picked.has(r.id) ? 'bg-emerald-50 dark:bg-emerald-900/30' : ''}`}>
                    <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggleOne(r.id)} className="h-4 w-4 shrink-0 accent-emerald-700" />
                    <span className={`inline-block h-3 w-3 shrink-0 rounded-sm ${SWATCH[r.status]}`} title={label[r.status]} />
                    <span className="min-w-0 flex-1 truncate font-medium">{r.fullName}</span>
                    <span className="hidden shrink-0 text-slate-500 sm:inline">{r.department} · {r.position}</span>
                    <span className="w-24 shrink-0 text-right tabular-nums text-slate-600 dark:text-slate-400">{human(r.nextExamDate)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-700">
          <button type="button" className={btn.secondary} onClick={onClose}>
            {t('Bekor qilish', 'Отмена', 'Cancel')}
          </button>
          <button type="button" className={btn.primary} disabled={!chosen.length || loading} onClick={() => onPrint(chosen, STATUS_ORDER.filter((s) => statuses.has(s)), department)}>
            {chosen.length ? `${t('Chop etish', 'Печать', 'Print')} (${chosen.length} ${t('ta', 'чел.', 'people')})` : t('Xodimlarni belgilang', 'Отметьте сотрудников', 'Tick employees')}
          </button>
        </div>
      </div>
    </div>
  )
}
