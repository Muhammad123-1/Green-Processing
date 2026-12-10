'use client'

/**
 * The deliveries an issue (or a day's issues) was taken from, by FIFO: the newest one in the cell, and a
 * small menu with all of them (batch, supplier, arrival day, kg) when it is clicked.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, X } from 'lucide-react'
import { toUzLatin } from '@/lib/cyrillicToUz'
import type { IssueBatch } from '@/lib/issueBatches'

export default function IssueBatchesCell({
  batches,
  unallocatedKg = 0,
  unit,
  lang,
}: {
  batches: IssueBatch[] | undefined
  unallocatedKg?: number
  unit: string
  lang: string
}) {
  const L = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const list = batches || []
  const newest = list[list.length - 1]

  const num = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
  const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
  const supplier = (s: string | null) => (s ? (lang === 'ru' || lang === 'en' ? s : toUzLatin(s)) : L("Ta'minotchi yozilmagan", 'Поставщик не указан', 'No supplier'))
  const batchName = (b: IssueBatch) => (b.batch ? `№${b.batch}` : L('Partiya yozilmagan', 'Партия не указана', 'No batch'))

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const width = 340
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
    const below = window.innerHeight - r.bottom
    setPos({ left, top: below > 260 ? r.bottom + 6 : Math.max(8, r.top - 6 - Math.min(360, 60 + list.length * 44)) })
  }, [open, list.length])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node)) return
      close()
    }
    // Esc closes only this menu, not the window it sits in
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return
      close()
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  if (!list.length && !(unallocatedKg > 0)) return <span className="text-slate-300">—</span>

  const total = list.reduce((n, b) => n + b.kg, 0) + (unallocatedKg > 0 ? unallocatedKg : 0)

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-xs transition-colors ${
          open ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 bg-white hover:border-emerald-400 dark:border-dark-700 dark:bg-dark-850'
        }`}
        title={L("Barcha partiyalarni ko'rish", 'Показать все партии', 'Show all batches')}
      >
        {newest ? (
          <span className="min-w-0 truncate">
            <span className="font-bold text-slate-800 dark:text-slate-100">{batchName(newest)}</span>
            <span className="text-slate-500"> · {supplier(newest.supplier)}</span>
          </span>
        ) : (
          <span className="text-slate-500">{L('Oldingi qoldiqdan', 'Из прежнего остатка', 'From earlier stock')}</span>
        )}
        {list.length + (unallocatedKg > 0 && newest ? 1 : 0) > 1 && (
          <span className="shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-black text-white">+{list.length - 1 + (unallocatedKg > 0 && newest ? 1 : 0)}</span>
        )}
        <ChevronDown size={12} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{ left: pos.left, top: pos.top, width: 340 }}
            className="fixed z-[200] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-dark-700 dark:bg-dark-900"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-dark-800">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                {L('Ishlatilgan partiyalar', 'Использованные партии', 'Batches used')} ({list.length}) · FIFO
              </span>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800" aria-label="Yopish">
                <X size={14} />
              </button>
            </div>
            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-dark-800">
              {[...list].reverse().map((b, i) => (
                <div key={i} className="flex items-start justify-between gap-3 px-3.5 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {batchName(b)}
                      {i === 0 && <span className="ml-1.5 rounded bg-emerald-100 px-1 py-px text-[9px] font-black uppercase text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">{L('oxirgi', 'последняя', 'latest')}</span>}
                    </div>
                    <div className="truncate text-slate-500">{supplier(b.supplier)}</div>
                    <div className="text-[11px] text-slate-400">{L('Kelgan', 'Поступила', 'Arrived')}: {dmy(b.arrivalDate)}</div>
                  </div>
                  <div className="shrink-0 font-mono font-bold text-slate-800 dark:text-slate-100">
                    {num(b.kg)} {unit}
                  </div>
                </div>
              ))}
              {unallocatedKg > 0 && (
                <div className="flex items-start justify-between gap-3 px-3.5 py-2 text-xs">
                  <div className="text-slate-500">{L('Oldingi qoldiqdan (partiyasi noma\'lum)', 'Из прежнего остатка (партия неизвестна)', 'From earlier stock (batch unknown)')}</div>
                  <div className="shrink-0 font-mono font-bold text-slate-800 dark:text-slate-100">
                    {num(unallocatedKg)} {unit}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-2 text-xs font-bold dark:border-dark-800 dark:bg-dark-850">
              <span className="text-slate-500">{L('Jami', 'Итого', 'Total')}</span>
              <span className="font-mono text-slate-900 dark:text-white">
                {num(total)} {unit}
              </span>
            </div>
            <p className="px-3.5 pb-2.5 pt-1 text-[10px] leading-snug text-slate-400 dark:bg-dark-850 bg-slate-50">
              {L('Hisob-kitob: avval kelgan partiya avval ishlatilgan deb olinadi.', 'Расчёт: раньше пришедшая партия расходуется первой.', 'A calculation: the oldest delivery is used first.')}
            </p>
          </div>,
          document.body,
        )}
    </>
  )
}
