'use client'

/**
 * Excel-like journal sheet: the official columns, grid lines, one record per row.
 * Type straight into a cell; leaving the cell (or Enter) saves that cell to the database.
 * The last row is empty: fill it and press "Add" to create a record.
 *
 * Normal app density (the header "Aa" control zooms the whole app); black on white, no colours except
 * green (approved / saved) and red (rejected / error).
 */
import React, { useEffect, useRef, useState } from 'react'

export interface SheetOption {
  value: string
  label: string
  tone?: 'good' | 'bad'
}

export interface SheetColumn {
  key: string
  header: string
  type: 'text' | 'textarea' | 'time' | 'date' | 'select' | 'choice' | 'checkbox' | 'readonly'
  required?: boolean
  options?: SheetOption[]
  suggestions?: string[]
  placeholder?: string
  /** CSS min-width, e.g. '14rem' */
  width?: string
  align?: 'left' | 'center'
  /** read-only cell renderer (status, computed dates) */
  render?: (row: any) => React.ReactNode
}

export interface SheetTexts {
  actions: string
  add: string
  adding: string
  remove: string
  required: string
  newRowHint: string
  saveError: string
}

const cellInput =
  'w-full min-h-9 px-2.5 py-2 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-emerald-600 dark:focus:bg-slate-950'

const toText = (v: unknown) => (v == null ? '' : typeof v === 'boolean' ? (v ? 'true' : '') : String(v))

function CellEditor({
  col,
  value,
  onChange,
  onCommit,
  listId,
  invalid,
}: {
  col: SheetColumn
  value: string
  onChange: (v: string) => void
  onCommit?: (v: string) => void
  listId?: string
  invalid?: boolean
}) {
  const common = { 'aria-label': col.header, 'aria-invalid': invalid || undefined }
  if (col.type === 'select' || col.type === 'choice') {
    const opt = col.options?.find((o) => o.value === value)
    const tone = opt?.tone === 'good' ? 'text-emerald-800 font-semibold' : opt?.tone === 'bad' ? 'text-red-700 font-semibold' : ''
    return (
      <select
        {...common}
        className={`${cellInput} cursor-pointer ${tone}`}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          onCommit?.(e.target.value)
        }}
      >
        <option value="">—</option>
        {(col.options || []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {value && !(col.options || []).some((o) => o.value === value) && <option value={value}>{value}</option>}
      </select>
    )
  }
  if (col.type === 'checkbox') {
    return (
      <div className="flex justify-center items-center min-h-9">
        <input
          {...common}
          type="checkbox"
          className="w-4 h-4 cursor-pointer"
          checked={value === 'true'}
          onChange={(e) => {
            const v = e.target.checked ? 'true' : ''
            onChange(v)
            onCommit?.(v)
          }}
        />
      </div>
    )
  }
  if (col.type === 'textarea') {
    return (
      <textarea
        {...common}
        rows={Math.min(4, Math.max(1, Math.ceil((value.length || 1) / 32)))}
        className={`${cellInput} resize-none leading-snug`}
        value={value}
        placeholder={col.placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onCommit?.(e.target.value)}
      />
    )
  }
  if (col.type === 'date') return <DateCell common={common} value={value} onChange={onChange} onCommit={onCommit} />
  return (
    <input
      {...common}
      type={col.type === 'time' ? 'time' : 'text'}
      list={listId}
      className={`${cellInput} ${col.align === 'center' ? 'text-center' : ''}`}
      value={value}
      placeholder={col.placeholder}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onCommit?.(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

/** A whole date with a plausible year: typing "2026" passes 0002, 0020, 0202 first, those are not saved. */
const completeDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number(v.slice(0, 4)) >= 2000

/**
 * Date cell with the browser calendar. A day picked in the calendar is saved a moment later (no need to
 * leave the cell); typed digits wait until the date is complete, so half-typed dates never reach the database.
 */
function DateCell({
  common,
  value,
  onChange,
  onCommit,
}: {
  common: Record<string, unknown>
  value: string
  onChange: (v: string) => void
  onCommit?: (v: string) => void
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clear = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])
  const commitNow = (v: string) => {
    clear()
    if (!v || completeDate(v)) onCommit?.(v)
  }
  return (
    <input
      {...common}
      type="date"
      className={`${cellInput} cursor-pointer`}
      value={value}
      onChange={(e) => {
        const v = e.target.value
        onChange(v)
        clear()
        if (completeDate(v)) timer.current = setTimeout(() => commitNow(v), 700)
      }}
      onBlur={(e) => commitNow(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

/** One saved cell: keeps its own draft, saves on leave, shows saving / error state. */
function SavedCell({ col, row, onSave }: { col: SheetColumn; row: any; onSave: (row: any, key: string, value: string) => Promise<void> }) {
  const original = toText(row[col.key])
  const [draft, setDraft] = useState(original)
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle')
  const [error, setError] = useState('')
  useEffect(() => setDraft(original), [original])
  // a date cell may ask twice for the same value (calendar pick, then leaving the cell): save it once
  const inFlight = useRef<string | null>(null)

  const commit = async (v: string) => {
    if (v === original || v === inFlight.current) return
    inFlight.current = v
    setState('saving')
    try {
      await onSave(row, col.key, v)
      setState('idle')
    } catch (e: any) {
      setError(e?.message || '')
      setState('error')
      setDraft(original)
    } finally {
      inFlight.current = null
    }
  }
  return (
    <td
      title={state === 'error' ? error : undefined}
      className={`border border-slate-300 dark:border-slate-700 p-0 align-top ${state === 'saving' ? 'bg-amber-50' : state === 'error' ? 'bg-red-50 outline outline-2 -outline-offset-2 outline-red-600' : ''}`}
    >
      <CellEditor col={col} value={draft} onChange={setDraft} onCommit={commit} listId={col.suggestions ? `sg-${col.key}` : undefined} />
    </td>
  )
}

export default function SheetTable({
  columns,
  rows,
  numberOf,
  newRow,
  setNewRow,
  onSaveCell,
  onCreate,
  onRemove,
  rowClassName,
  texts,
  newRowRef,
  rowActions,
}: {
  columns: SheetColumn[]
  rows: any[]
  numberOf: (row: any, index: number) => React.ReactNode
  newRow: Record<string, string> | null
  setNewRow: (v: Record<string, string>) => void
  onSaveCell: (row: any, key: string, value: string) => Promise<void>
  onCreate: (values: Record<string, string>) => Promise<void>
  onRemove: (row: any) => void
  rowClassName?: (row: any) => string
  texts: SheetTexts
  newRowRef?: React.RefObject<HTMLTableRowElement | null>
  /** extra buttons in the action cell of a saved row */
  rowActions?: (row: any) => React.ReactNode
}) {
  const [adding, setAdding] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const [addError, setAddError] = useState('')
  const addingRef = useRef(false)

  const add = async () => {
    if (!newRow || addingRef.current) return
    const miss = columns.filter((c) => c.required && !String(newRow[c.key] || '').trim()).map((c) => c.key)
    setMissing(miss)
    if (miss.length) {
      setAddError(`${columns.filter((c) => miss.includes(c.key)).map((c) => c.header).join(', ')}: ${texts.required}`)
      return
    }
    addingRef.current = true
    setAdding(true)
    setAddError('')
    try {
      await onCreate(newRow)
      setMissing([])
    } catch (e: any) {
      setAddError(e?.message || texts.saveError)
    } finally {
      addingRef.current = false
      setAdding(false)
    }
  }

  return (
    <div className="space-y-2">
      {columns
        .filter((c) => c.suggestions?.length)
        .map((c) => (
          <datalist key={c.key} id={`sg-${c.key}`}>
            {c.suggestions!.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        ))}
      <div className="overflow-x-auto border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900">
        <table className="border-collapse w-full text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-200 dark:bg-slate-800">
              <th className="border border-slate-400 dark:border-slate-600 px-2 py-2.5 w-12 text-center font-bold">№</th>
              {columns.map((c) => (
                <th
                  key={c.key}
                  style={{ minWidth: c.width || '9rem' }}
                  className="border border-slate-400 dark:border-slate-600 px-2.5 py-2.5 text-left align-bottom font-bold leading-snug"
                >
                  {c.header}
                  {c.required && <span className="text-red-700"> *</span>}
                </th>
              ))}
              <th className="border border-slate-400 dark:border-slate-600 px-2 py-2.5 w-28 text-center font-bold">{texts.actions}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id} className={rowClassName?.(row) || ''}>
                <td className="border border-slate-300 dark:border-slate-700 px-2 text-center font-semibold text-slate-600 bg-slate-50 dark:bg-slate-800/60">{numberOf(row, i)}</td>
                {columns.map((c) =>
                  c.type === 'readonly' ? (
                    <td key={c.key} className="border border-slate-300 dark:border-slate-700 px-2.5 py-2 align-middle">
                      {c.render ? c.render(row) : toText(row[c.key])}
                    </td>
                  ) : (
                    <SavedCell key={c.key} col={c} row={row} onSave={onSaveCell} />
                  )
                )}
                <td className="border border-slate-300 dark:border-slate-700 p-1 text-center space-y-1">
                  {rowActions?.(row)}
                  <button
                    type="button"
                    onClick={() => onRemove(row)}
                    className="min-h-8 px-3 rounded-md border border-red-300 text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    {texts.remove}
                  </button>
                </td>
              </tr>
            ))}

            {newRow && (
              <tr ref={newRowRef} className="bg-emerald-50/60 dark:bg-emerald-950/20">
                <td className="border border-slate-300 dark:border-slate-700 px-2 text-center text-emerald-800 font-bold">+</td>
                {columns.map((c) =>
                  c.type === 'readonly' ? (
                    <td key={c.key} className="border border-slate-300 dark:border-slate-700 px-2.5 text-slate-400">—</td>
                  ) : (
                    <td
                      key={c.key}
                      className={`border border-slate-300 dark:border-slate-700 p-0 align-top ${missing.includes(c.key) ? 'outline outline-2 -outline-offset-2 outline-red-600 bg-red-50' : ''}`}
                    >
                      <CellEditor
                        col={c}
                        value={newRow[c.key] ?? ''}
                        invalid={missing.includes(c.key)}
                        listId={c.suggestions ? `sg-${c.key}` : undefined}
                        onChange={(v) => {
                          setMissing((m) => m.filter((k) => k !== c.key))
                          setNewRow({ ...newRow, [c.key]: v })
                        }}
                      />
                    </td>
                  )
                )}
                <td className="border border-slate-300 dark:border-slate-700 p-1 text-center">
                  <button
                    type="button"
                    onClick={add}
                    disabled={adding}
                    className="min-h-8 px-3 rounded-md bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    {adding ? texts.adding : texts.add}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {addError ? (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
          {addError}
        </p>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-400">{texts.newRowHint}</p>
      )}
    </div>
  )
}
