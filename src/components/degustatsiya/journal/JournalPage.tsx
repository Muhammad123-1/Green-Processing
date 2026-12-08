'use client'

/**
 * One calm, large-print page for every SanPiN journal (brakerage, food samples, first aid, drivers).
 * Records are shown as the official Excel-like sheet (the way the journals were kept on paper / in Excel):
 * type in a cell and it is saved to the database when the cell is left. Built for older users: 16-18px
 * text, 48px rows, black on white, green = approved / save, red = rejected / error.
 *
 * Nothing measured is pre-filled: quick-pick buttons only fill a field when the user taps them.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import SheetTable, { type SheetColumn, type SheetTexts } from './SheetTable'
import PrintSheet from './PrintSheet'

export interface Option {
  value: string
  label: string
  tone?: 'good' | 'bad'
}

export interface FieldDef {
  key: string
  label: string
  type: 'text' | 'textarea' | 'time' | 'choice' | 'select'
  required?: boolean
  placeholder?: string
  hint?: string
  options?: Option[]
  /** tap-to-fill phrases (the user chooses; nothing is filled automatically) */
  suggestions?: string[]
  /** remember the last value typed on this device (the person's own signature, the commission) */
  remember?: boolean
  /** value for a new record (e.g. the current time) */
  initial?: () => string
  wide?: boolean
  /** official column title of the paper / Excel journal */
  header?: string
  /** minimum column width, e.g. '16rem' */
  width?: string
}

export interface SummaryLine {
  label: string
  value: string
}

export interface JournalConfig {
  id: string
  title: string
  subtitle: string
  api: string
  addLabel: string
  emptyText: string
  fields: FieldDef[]
  /** headline and details of one saved record in the list */
  summary: (item: any) => { title: string; badge?: { text: string; tone: 'good' | 'bad' }; lines: SummaryLine[] }
  printTitle: string
  printColumns: Array<{ label: string; value: (item: any) => string; width?: number; align?: 'left' | 'center' }>
  /** signature lines under the printed sheet */
  printSignatures?: string[]
  /** highlight of a printed row (rejected dish, driver not cleared) */
  printTone?: (item: any) => 'normal' | 'warn' | 'bad'
  excelUrl?: (date: string) => string
  /** names offered as one-tap starts (e.g. drivers not yet checked today) */
  quickPicks?: { field: string; label: string; load: () => Promise<string[]> }
  /** initial values from settings, applied to new records under remembered ones */
  loadDefaults?: () => Promise<Record<string, string>>
  /** records kept only in this browser by the old version of the page */
  legacy?: { key: string; map: (old: any) => Record<string, unknown> | null }
  /** background of a saved row, e.g. rejected dishes */
  rowClassName?: (item: any) => string
}

export interface JournalTexts {
  today: string
  prev: string
  next: string
  days: string
  backToDay: string
  save: string
  saving: string
  cancel: string
  edit: string
  remove: string
  confirmRemove: string
  print: string
  exportCsv: string
  exportExcel: string
  required: string
  loading: string
  loadError: string
  retry: string
  saved: string
  removed: string
  noDays: string
  records: string
  editTitle: string
  newTitle: string
  legacyFound: (n: number) => string
  legacyUpload: string
  legacyDone: (ok: number, failed: number) => string
  quickPicksEmpty: string
  sheet: SheetTexts
  excelPeriod: string
  excelDay: string
  excelMonth: string
  excelAll: string
}

const tashkentToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

const shiftDate = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

const rememberKey = (journal: string, field: string) => `gp_journal_last_${journal}_${field}`

export function nowTime() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
}

// ------------------------------------------------------------------ small building blocks

const btnBase = 'inline-flex items-center justify-center gap-2 min-h-9 px-3.5 rounded-lg text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer'
export const btn = {
  primary: `${btnBase} bg-emerald-700 text-white hover:bg-emerald-800`,
  secondary: `${btnBase} bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-600 dark:hover:bg-slate-800`,
  danger: `${btnBase} bg-white text-red-700 border border-red-300 hover:bg-red-50 dark:bg-slate-900 dark:text-red-400 dark:border-red-800`,
}

const inputCls =
  'w-full min-h-9 px-4 py-2.5 rounded-lg border border-slate-400 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-600'

// ------------------------------------------------------------------ the page

export default function JournalPage({ config, t }: { config: JournalConfig; t: JournalTexts }) {
  const [date, setDate] = useState(tashkentToday)
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [newRow, setNewRow] = useState<Record<string, string> | null>(null)
  const newRowRef = useRef<HTMLTableRowElement | null>(null)
  const [showDays, setShowDays] = useState(false)
  const [excelPeriod, setExcelPeriod] = useState<'day' | 'month' | 'all'>('day')
  const [days, setDays] = useState<Array<{ date: string; count: number }> | null>(null) // null while loading
  const [defaults, setDefaults] = useState<Record<string, string>>({})
  const [picks, setPicks] = useState<string[] | null>(null)
  const [legacyRows, setLegacyRows] = useState<any[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch(`${config.api}?date=${date}`, { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) throw new Error(json.error || t.loadError)
      setItems(json.items || [])
    } catch (e: any) {
      setLoadError(e?.message || t.loadError)
    } finally {
      setLoading(false)
    }
  }, [config.api, date, t.loadError])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    config.loadDefaults?.().then(setDefaults).catch(() => {})
    config.quickPicks?.load().then(setPicks).catch(() => setPicks([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.id])

  // Records the old page kept only in this browser
  useEffect(() => {
    const key = config.legacy?.key
    if (!key) return
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]')
      if (Array.isArray(raw)) setLegacyRows(raw.filter(Boolean))
    } catch {
      setLegacyRows([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.legacy?.key])

  const blankRow = useCallback(
    (preset: Record<string, string> = {}) => {
      const values: Record<string, string> = {}
      for (const f of config.fields) {
        let v = f.initial ? f.initial() : ''
        if (defaults[f.key]) v = defaults[f.key]
        if (f.remember) {
          try {
            v = localStorage.getItem(rememberKey(config.id, f.key)) || v
          } catch {}
        }
        values[f.key] = v
      }
      return { ...values, ...preset }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.id, defaults]
  )

  // the empty last row of the sheet, ready for the next record
  useEffect(() => {
    setNewRow(blankRow())
  }, [blankRow, date])

  const startRow = (preset: Record<string, string>) => {
    setNewRow(blankRow(preset))
    setTimeout(() => newRowRef.current?.scrollIntoView({ block: 'center' }), 0)
  }

  /** one edited cell of a saved record */
  const saveCell = async (row: any, key: string, value: string) => {
    const res = await fetch(config.api, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.id, [key]: value }) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success) {
      const msg = json.error || t.loadError
      toast.error(msg)
      throw new Error(msg)
    }
    setItems((list) => list.map((it) => (it.id === row.id ? json.item : it)))
  }

  const create = async (values: Record<string, string>) => {
    const res = await fetch(config.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, ...values }) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success) throw new Error(json.error || t.loadError)
    for (const f of config.fields) {
      if (f.remember && values[f.key]) {
        try {
          localStorage.setItem(rememberKey(config.id, f.key), values[f.key])
        } catch {}
      }
    }
    toast.success(t.saved)
    setItems((list) => [...list, json.item])
    setNewRow(blankRow())
  }

  const remove = async (item: any) => {
    if (!window.confirm(t.confirmRemove)) return
    const res = await fetch(`${config.api}?id=${item.id}`, { method: 'DELETE' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success) {
      toast.error(json.error || t.loadError)
      return
    }
    toast.success(t.removed)
    setItems((list) => list.filter((it) => it.id !== item.id))
  }

  const openDays = async () => {
    setShowDays(true)
    setDays(null)
    try {
      const res = await fetch(`${config.api}?days=1`, { cache: 'no-store' })
      const json = await res.json()
      setDays(json.days || [])
    } catch {
      setDays([])
    }
  }

  const uploadLegacy = async () => {
    if (!config.legacy) return
    let ok = 0
    const failed: any[] = []
    for (const old of legacyRows) {
      const mapped = config.legacy.map(old)
      if (!mapped) {
        failed.push(old)
        continue
      }
      const res = await fetch(config.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapped) }).catch(() => null)
      if (res?.ok) ok++
      else failed.push(old)
    }
    try {
      if (failed.length) localStorage.setItem(config.legacy.key, JSON.stringify(failed))
      else localStorage.removeItem(config.legacy.key)
    } catch {}
    setLegacyRows(failed)
    toast.info(t.legacyDone(ok, failed.length))
    await load()
  }

  const exportCsv = () => {
    const header = ['№', ...config.printColumns.map((c) => c.label)]
    const rows = items.map((it) => [String(it.orderNumber ?? ''), ...config.printColumns.map((c) => c.value(it))])
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${config.id}_${date}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const pending = useMemo(() => {
    if (!config.quickPicks || !picks) return []
    const done = new Set(items.map((i) => String(i[config.quickPicks!.field] || '').trim()))
    return picks.filter((p) => !done.has(p.trim()))
  }, [picks, items, config.quickPicks])

  const isToday = date === tashkentToday()

  const columns = useMemo<SheetColumn[]>(
    () =>
      config.fields.map((f) => ({
        key: f.key,
        header: f.header || f.label,
        type: f.type,
        required: f.required,
        options: f.options,
        suggestions: f.suggestions,
        width: f.width || (f.type === 'textarea' ? '16rem' : f.type === 'time' ? '8rem' : undefined),
        align: f.type === 'time' ? 'center' : undefined,
      })),
    [config.fields]
  )

  return (
    <div className="max-w-[110rem] mx-auto space-y-4 pb-16 text-slate-900 dark:text-slate-100 text-sm">
      {/* ---------------- screen ---------------- */}
      <div className="no-print space-y-4">
        <div>
          <h1 className="text-xl font-bold leading-tight">{config.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{config.subtitle}</p>
        </div>

        {legacyRows.length > 0 && (
          <div className="rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">{t.legacyFound(legacyRows.length)}</p>
            <button type="button" className={btn.primary} onClick={uploadLegacy}>
              {t.legacyUpload}
            </button>
          </div>
        )}

        {/* Date */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn.secondary} onClick={() => { setShowDays(false); setDate((d) => shiftDate(d, -1)) }} aria-label={t.prev}>
            ‹ {t.prev}
          </button>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && (setShowDays(false), setDate(e.target.value))}
            className={inputCls.replace("w-full ", "w-auto ") + " font-semibold"}
            aria-label="Sana"
          />
          <button type="button" className={btn.secondary} onClick={() => { setShowDays(false); setDate((d) => shiftDate(d, 1)) }} aria-label={t.next}>
            {t.next} ›
          </button>
          {!isToday && (
            <button type="button" className={btn.secondary} onClick={() => { setShowDays(false); setDate(tashkentToday()) }}>
              {t.today}
            </button>
          )}
          <button type="button" className={btn.secondary} onClick={showDays ? () => setShowDays(false) : openDays}>
            {showDays ? t.backToDay : t.days}
          </button>
        </div>

        {showDays ? (
          <section className="rounded-lg border border-slate-200 dark:border-slate-700 divide-y-2 divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {days === null && <p className="p-4 text-slate-600">{t.loading}</p>}
            {days?.length === 0 && <p className="p-4 text-slate-600">{t.noDays}</p>}
            {days?.map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => { setDate(d.date); setShowDays(false) }}
                className="w-full flex items-center justify-between p-4 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="font-semibold">{d.date}</span>
                <span className="text-slate-600 dark:text-slate-400">
                  {d.count} {t.records}
                </span>
              </button>
            ))}
          </section>
        ) : (
          <>
            {/* Actions */}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.primary} onClick={() => startRow({})}>
                + {config.addLabel}
              </button>
              <button type="button" className={btn.secondary} onClick={() => window.print()} disabled={!items.length}>
                {t.print}
              </button>
              <button type="button" className={btn.secondary} onClick={exportCsv} disabled={!items.length}>
                {t.exportCsv}
              </button>
              {config.excelUrl && (
                <span className="inline-flex items-stretch rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden">
                  <select
                    aria-label={t.excelPeriod}
                    value={excelPeriod}
                    onChange={(e) => setExcelPeriod(e.target.value as 'day' | 'month' | 'all')}
                    className="px-2 text-sm bg-white dark:bg-slate-900 border-r border-slate-300 dark:border-slate-600 cursor-pointer"
                  >
                    <option value="day">{t.excelDay}</option>
                    <option value="month">{t.excelMonth}</option>
                    <option value="all">{t.excelAll}</option>
                  </select>
                  <a className="inline-flex items-center px-3.5 min-h-9 text-sm font-semibold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800" href={`${config.excelUrl(date)}&period=${excelPeriod}`}>
                    {t.exportExcel}
                  </a>
                </span>
              )}
            </div>

            {loading && <p className="text-slate-600">{t.loading}</p>}
            {loadError ? (
              <div role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-red-800 dark:text-red-300">{loadError}</span>
                <button type="button" className={btn.secondary} onClick={load}>
                  {t.retry}
                </button>
              </div>
            ) : (
              <SheetTable
                columns={columns}
                rows={items}
                numberOf={(row) => row.orderNumber}
                newRow={newRow}
                setNewRow={setNewRow}
                newRowRef={newRowRef}
                onSaveCell={saveCell}
                onCreate={create}
                onRemove={remove}
                rowClassName={config.rowClassName}
                texts={t.sheet}
              />
            )}
            {/* Quick picks under the sheet: e.g. drivers not checked yet today */}
            {config.quickPicks && (
              <details className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" open={pending.length > 0 && pending.length <= 6}>
                <summary className="cursor-pointer select-none p-4 text-base font-bold">
                  {config.quickPicks.label}: {pending.length}
                </summary>
                <div className="px-4 pb-4">
                  {pending.length === 0 ? (
                    <p className="text-slate-600 dark:text-slate-400">{t.quickPicksEmpty}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {pending.map((name) => (
                        <button key={name} type="button" className={btn.secondary} onClick={() => startRow({ [config.quickPicks!.field]: name })}>
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            )}
          </>
        )}
      </div>

      {/* ---------------- print (A4 landscape) ---------------- */}
      <PrintSheet
        title={config.printTitle}
        subtitle={`Сана: ${date.split('-').reverse().join('.')}`}
        columns={config.printColumns.map((c) => ({ label: c.label, width: c.width, align: c.align }))}
        rows={items.map((it) => config.printColumns.map((c) => c.value(it) || ''))}
        rowTone={(i) => config.printTone?.(items[i]) || 'normal'}
        signatures={config.printSignatures}
      />
    </div>
  )
}
