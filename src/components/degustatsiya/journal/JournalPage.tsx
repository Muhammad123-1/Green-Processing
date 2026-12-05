'use client'

/**
 * One calm, large-print page for every SanPiN journal (brakerage, food samples, first aid, drivers).
 * Built for older users: 18px text, 48px buttons, black on white, two colours only (green = save /
 * allowed, red = rejected / delete), one record edited at a time in a plain form, no animations.
 *
 * Nothing measured is pre-filled: quick-pick buttons only fill a field when the user taps them.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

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
  printColumns: Array<{ label: string; value: (item: any) => string }>
  printFooter?: (items: any[]) => React.ReactNode
  excelUrl?: (date: string) => string
  /** names offered as one-tap starts (e.g. drivers not yet checked today) */
  quickPicks?: { field: string; label: string; load: () => Promise<string[]> }
  /** initial values from settings, applied to new records under remembered ones */
  loadDefaults?: () => Promise<Record<string, string>>
  /** records kept only in this browser by the old version of the page */
  legacy?: { key: string; map: (old: any) => Record<string, unknown> | null }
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

const btnBase = 'inline-flex items-center justify-center gap-2 min-h-12 px-5 rounded-lg text-base font-semibold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer'
export const btn = {
  primary: `${btnBase} bg-emerald-700 text-white hover:bg-emerald-800`,
  secondary: `${btnBase} bg-white text-slate-900 border-2 border-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-600 dark:hover:bg-slate-800`,
  danger: `${btnBase} bg-white text-red-700 border-2 border-red-300 hover:bg-red-50 dark:bg-slate-900 dark:text-red-400 dark:border-red-800`,
}

const inputCls =
  'w-full min-h-12 px-4 py-2.5 rounded-lg border-2 border-slate-400 bg-white text-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-600'

function Badge({ text, tone }: { text: string; tone: 'good' | 'bad' }) {
  return (
    <span
      className={`inline-block px-3 py-1 rounded-md text-base font-semibold ${
        tone === 'good' ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' : 'bg-red-50 text-red-800 border border-red-300'
      }`}
    >
      {text}
    </span>
  )
}

function Field({ def, value, onChange, requiredText }: { def: FieldDef; value: string; onChange: (v: string) => void; requiredText: string }) {
  const id = `f-${def.key}`
  return (
    <div className={def.wide || def.type === 'textarea' ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="block text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
        {def.label}
        {def.required && <span className="text-red-700 dark:text-red-400" aria-label={requiredText}> *</span>}
      </label>

      {def.type === 'choice' ? (
        <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2" id={id}>
          {(def.options || []).map((o) => {
            const active = value === o.value
            const activeCls =
              o.tone === 'bad'
                ? 'bg-red-700 border-red-700 text-white'
                : 'bg-emerald-700 border-emerald-700 text-white'
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(o.value)}
                className={`min-h-12 px-5 rounded-lg border-2 text-base font-semibold cursor-pointer ${
                  active ? activeCls : 'bg-white border-slate-300 text-slate-900 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-600'
                }`}
              >
                {o.label}
              </button>
            )
          })}
        </div>
      ) : def.type === 'select' ? (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
          <option value="">—</option>
          {(def.options || []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          {value && !(def.options || []).some((o) => o.value === value) && <option value={value}>{value}</option>}
        </select>
      ) : def.type === 'textarea' ? (
        <textarea id={id} rows={3} value={value} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} className={`${inputCls} leading-relaxed`} />
      ) : (
        <input
          id={id}
          type={def.type === 'time' ? 'time' : 'text'}
          value={value}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        />
      )}

      {def.suggestions && def.suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {def.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange(s)}
              className="px-3 py-2 rounded-md border border-slate-300 bg-slate-50 text-base text-slate-800 hover:bg-slate-100 text-left cursor-pointer dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {def.hint && <p className="mt-1.5 text-base text-slate-600 dark:text-slate-400">{def.hint}</p>}
    </div>
  )
}

// ------------------------------------------------------------------ the page

export default function JournalPage({ config, t }: { config: JournalConfig; t: JournalTexts }) {
  const [date, setDate] = useState(tashkentToday)
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<{ id?: number; values: Record<string, string> } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [showDays, setShowDays] = useState(false)
  const [days, setDays] = useState<Array<{ date: string; count: number }>>([])
  const [defaults, setDefaults] = useState<Record<string, string>>({})
  const [picks, setPicks] = useState<string[] | null>(null)
  const [legacyRows, setLegacyRows] = useState<any[]>([])
  const formRef = useRef<HTMLDivElement>(null)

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

  const openNew = (preset: Record<string, string> = {}) => {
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
    setForm({ values: { ...values, ...preset } })
    setFormError(null)
    setTimeout(() => formRef.current?.scrollIntoView({ block: 'start' }), 0)
  }

  const openEdit = (item: any) => {
    const values: Record<string, string> = {}
    for (const f of config.fields) values[f.key] = item[f.key] == null ? '' : String(item[f.key])
    setForm({ id: item.id, values })
    setFormError(null)
    setTimeout(() => formRef.current?.scrollIntoView({ block: 'start' }), 0)
  }

  const save = async () => {
    if (!form || savingRef.current) return
    const missing = config.fields.find((f) => f.required && !String(form.values[f.key] || '').trim())
    if (missing) {
      setFormError(`${missing.label}: ${t.required}`)
      return
    }
    savingRef.current = true
    setSaving(true)
    setFormError(null)
    try {
      const body = form.id ? { id: form.id, ...form.values } : { date, ...form.values }
      const res = await fetch(config.api, { method: form.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) throw new Error(json.error || t.loadError)
      for (const f of config.fields) {
        if (f.remember && form.values[f.key]) {
          try {
            localStorage.setItem(rememberKey(config.id, f.key), form.values[f.key])
          } catch {}
        }
      }
      toast.success(t.saved)
      setForm(null)
      await load()
    } catch (e: any) {
      setFormError(e?.message || t.loadError)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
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
    if (form?.id === item.id) setForm(null)
    await load()
  }

  const openDays = async () => {
    setShowDays(true)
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

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-16 text-slate-900 dark:text-slate-100 text-lg">
      {/* ---------------- screen ---------------- */}
      <div className="no-print space-y-5">
        <div>
          <h1 className="text-3xl font-bold leading-tight">{config.title}</h1>
          <p className="mt-1 text-lg text-slate-600 dark:text-slate-400">{config.subtitle}</p>
        </div>

        {legacyRows.length > 0 && (
          <div className="rounded-lg border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg">{t.legacyFound(legacyRows.length)}</p>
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
          <section className="rounded-lg border-2 border-slate-200 dark:border-slate-700 divide-y-2 divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {days.length === 0 && <p className="p-5 text-slate-600">{t.noDays}</p>}
            {days.map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => { setDate(d.date); setShowDays(false) }}
                className="w-full flex items-center justify-between p-4 text-left text-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
              <button type="button" className={btn.primary} onClick={() => openNew()}>
                + {config.addLabel}
              </button>
              <button type="button" className={btn.secondary} onClick={() => window.print()} disabled={!items.length}>
                {t.print}
              </button>
              <button type="button" className={btn.secondary} onClick={exportCsv} disabled={!items.length}>
                {t.exportCsv}
              </button>
              {config.excelUrl && (
                <a className={btn.secondary} href={config.excelUrl(date)} target="_blank" rel="noreferrer">
                  {t.exportExcel}
                </a>
              )}
            </div>

            {/* Form */}
            {form && (
              <div ref={formRef} className="rounded-lg border-2 border-emerald-700 bg-white dark:bg-slate-900 p-5 space-y-5 scroll-mt-4">
                <h2 className="text-2xl font-bold">{form.id ? t.editTitle : t.newTitle}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {config.fields.map((f) => (
                    <Field
                      key={f.key}
                      def={f}
                      value={form.values[f.key] ?? ''}
                      requiredText={t.required}
                      onChange={(v) => {
                        setFormError(null)
                        setForm((cur) => (cur ? { ...cur, values: { ...cur.values, [f.key]: v } } : cur))
                      }}
                    />
                  ))}
                </div>
                {formError && (
                  <p role="alert" className="rounded-lg border-2 border-red-300 bg-red-50 dark:bg-red-950/30 p-4 text-lg font-semibold text-red-800 dark:text-red-300">
                    {formError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn.primary} onClick={save} disabled={saving}>
                    {saving ? t.saving : t.save}
                  </button>
                  <button type="button" className={btn.secondary} onClick={() => setForm(null)} disabled={saving}>
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}

            {/* Quick picks: e.g. drivers not checked yet today */}
            {config.quickPicks && !form && (
              <section className="space-y-2">
                <h2 className="text-xl font-bold">{config.quickPicks.label}</h2>
                {pending.length === 0 ? (
                  <p className="text-slate-600 dark:text-slate-400">{t.quickPicksEmpty}</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {pending.map((name) => (
                      <button key={name} type="button" className={btn.secondary} onClick={() => openNew({ [config.quickPicks!.field]: name })}>
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* List */}
            <section aria-live="polite" className="space-y-3">
              {loading && <p className="text-slate-600">{t.loading}</p>}
              {loadError && (
                <div role="alert" className="rounded-lg border-2 border-red-300 bg-red-50 dark:bg-red-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-lg text-red-800 dark:text-red-300">{loadError}</span>
                  <button type="button" className={btn.secondary} onClick={load}>
                    {t.retry}
                  </button>
                </div>
              )}
              {!loading && !loadError && items.length === 0 && (
                <p className="rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-600 dark:text-slate-400">{config.emptyText}</p>
              )}
              {items.map((item) => {
                const s = config.summary(item)
                return (
                  <article key={item.id} className="rounded-lg border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h3 className="text-xl font-bold">
                        <span className="text-slate-500 font-semibold mr-2">№{item.orderNumber}</span>
                        {s.title}
                      </h3>
                      {s.badge && <Badge {...s.badge} />}
                    </div>
                    <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                      {s.lines
                        .filter((l) => l.value)
                        .map((l) => (
                          <div key={l.label}>
                            <dt className="text-base text-slate-600 dark:text-slate-400">{l.label}</dt>
                            <dd className="text-lg">{l.value}</dd>
                          </div>
                        ))}
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" className={btn.secondary} onClick={() => openEdit(item)}>
                        {t.edit}
                      </button>
                      <button type="button" className={btn.danger} onClick={() => remove(item)}>
                        {t.remove}
                      </button>
                    </div>
                  </article>
                )
              })}
            </section>
          </>
        )}
      </div>

      {/* ---------------- print ---------------- */}
      <div className="hidden print:block text-black text-[11pt]">
        <h1 className="text-center text-[14pt] font-bold">{config.printTitle}</h1>
        <p className="text-center mb-3">{date}</p>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="border border-black p-1">№</th>
              {config.printColumns.map((c) => (
                <th key={c.label} className="border border-black p-1 text-left">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td className="border border-black p-1 text-center">{it.orderNumber}</td>
                {config.printColumns.map((c) => (
                  <td key={c.label} className="border border-black p-1 align-top">
                    {c.value(it)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {config.printFooter?.(items)}
      </div>
    </div>
  )
}
