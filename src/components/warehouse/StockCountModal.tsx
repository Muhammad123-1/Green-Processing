'use client'

/**
 * Stock count (inventarizatsiya) of gloves, hygiene and disinfectants: what is in the warehouse at the end
 * of a day, after that day's issues. The director panel carries their stock from the latest count.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ClipboardCheck, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { HYGIENE_EXPENSE_FIELDS } from '@/lib/shopReport'

type Lang = 'uz' | 'ru' | 'en'
interface Count { id: number; date: string; productName: string; quantity: number; countedBy: string | null }

export default function StockCountModal({ lang, today, userName, onClose }: { lang: Lang; today: string; userName?: string; onClose: () => void }) {
  const L = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const [date, setDate] = useState(today)
  const [countedBy, setCountedBy] = useState(userName || '')
  const [note, setNote] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [counts, setCounts] = useState<Count[]>([])
  const [saving, setSaving] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const load = () =>
    fetch('/api/stock-counts', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setCounts(Array.isArray(j.counts) ? j.counts : []))
      .catch(() => {})
  useEffect(() => {
    load()
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  /** the latest count of each item */
  const last = useMemo(() => {
    const m = new Map<string, Count>()
    for (const c of counts) if (!m.has(c.productName)) m.set(c.productName, c)
    return m
  }, [counts])
  const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

  const save = async () => {
    const items = HYGIENE_EXPENSE_FIELDS.map((f) => ({ field: f.field, quantity: values[f.field] ?? '' })).filter((x) => String(x.quantity).trim() !== '')
    if (!items.length) return toast.error(L("Hech bo'lmasa bitta mahsulot sonini yozing", 'Укажите количество хотя бы одного товара', 'Enter at least one quantity'))
    setSaving(true)
    try {
      const res = await fetch('/api/stock-counts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, countedBy, note, items }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      toast.success(L(`Sanoq saqlandi: ${j.saved} ta mahsulot`, `Пересчёт сохранён: ${j.saved} поз.`, `Count saved: ${j.saved} items`))
      setValues({})
      load()
    } catch (e: any) {
      toast.error(e?.message || 'Xatolik')
    } finally {
      setSaving(false)
    }
  }

  if (!mounted) return null
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl dark:bg-dark-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-dark-750">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <ClipboardCheck className="text-amber-500" size={20} /> {L("Sanoq (inventarizatsiya)", 'Пересчёт (инвентаризация)', 'Stock count')}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {L(
                "Omborda kun oxirida (shu kungi chiqim yozilgandan keyin) nechta borligini sanab yozing. Direktor panelidagi qoldiq shu sondan hisoblanadi; sanalmagan mahsulotni bo'sh qoldiring.",
                'Укажите, сколько есть на складе в конце дня (после записи расхода за день). Остаток в панели директора считается от этого числа; непересчитанное оставьте пустым.',
                "Enter what is in the warehouse at the end of the day (after the day's issues). The director panel's stock is carried from it; leave uncounted items empty."
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {L('Sanoq kuni (kun oxiri)', 'Дата пересчёта (конец дня)', 'Count day (end of day)')}
              <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white" />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {L('Kim sanadi', 'Кто пересчитал', 'Counted by')}
              <input value={countedBy} onChange={(e) => setCountedBy(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white" />
            </label>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-dark-750">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:bg-dark-850">
                <tr>
                  <th className="px-3 py-2">{L('Mahsulot', 'Товар', 'Item')}</th>
                  <th className="px-3 py-2">{L('Oxirgi sanoq', 'Последний пересчёт', 'Last count')}</th>
                  <th className="px-3 py-2 text-right">{L('Hozir sanaldi (dona)', 'Пересчитано (шт)', 'Counted now (pcs)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
                {HYGIENE_EXPENSE_FIELDS.map((f) => {
                  const c = last.get(f.label)
                  return (
                    <tr key={f.field}>
                      <td className="px-3 py-1.5 font-semibold text-slate-800 dark:text-slate-100">{f.label}</td>
                      <td className="px-3 py-1.5 text-xs text-slate-500">{c ? `${c.quantity.toLocaleString('ru-RU')} · ${dmy(c.date)}` : '—'}</td>
                      <td className="px-3 py-1.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={values[f.field] ?? ''}
                          onChange={(e) => setValues((v) => ({ ...v, [f.field]: e.target.value }))}
                          placeholder="—"
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right font-mono text-sm text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {L('Izoh', 'Комментарий', 'Note')}
            <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white" />
          </label>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 dark:bg-dark-800 dark:text-slate-200">
              {L('Yopish', 'Закрыть', 'Close')}
            </button>
            <button type="button" disabled={saving} onClick={save} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-400 disabled:opacity-50">
              {saving && <Loader2 size={14} className="animate-spin" />} {L('Sanoqni saqlash', 'Сохранить пересчёт', 'Save count')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
