'use client'

/**
 * Production of one product in one range, day by day (newest first): what was issued to the shop and the
 * deliveries it came from (FIFO), the finished product made of it and the brak. Read by the director's
 * product window; the figures add up to the window's «Sexga chiqim», «Ishlab chiqarildi» and «Brak».
 */
import React, { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { FINISHED_GROUPS } from '@/lib/productPeriod'
import { toUzLatin } from '@/lib/cyrillicToUz'
import type { ProductionDay } from '@/lib/productPeriodService'

const PAGE = 31

export default function ProductProductionDays({
  canonicalId,
  from,
  to,
  unit,
  lang,
}: {
  canonicalId: string
  from: string
  to: string
  unit: string
  lang: 'uz' | 'ru' | 'en'
}) {
  const L = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const [days, setDays] = useState<ProductionDay[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)

  useEffect(() => {
    const ctrl = new AbortController()
    setDays(null)
    setError(null)
    setShown(PAGE)
    const q = new URLSearchParams({ canonicalId, production: `${from}_${to}` })
    fetch(`/api/director/product-period?${q}`, { cache: 'no-store', signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        setDays(j.days as ProductionDay[])
      })
      .catch((e) => e?.name !== 'AbortError' && setError(e?.message || 'Xatolik'))
    return () => ctrl.abort()
  }, [canonicalId, from, to])

  const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 1 }))
  const qty = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${num(n)} ${unit}`)
  const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
  const supplier = (s: string | null) => (s ? (lang === 'uz' ? toUzLatin(s) : s) : L("Ta'minotchi yozilmagan", 'Поставщик не указан', 'No supplier'))
  const groupName = (id: string) => {
    const g = FINISHED_GROUPS.find((x) => x.id === id)
    return g ? L(g.uz, g.ru, g.en) : id
  }

  if (error) return <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div>
  if (!days)
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
        <Loader2 size={16} className="animate-spin" /> {L('Yuklanmoqda…', 'Загрузка…', 'Loading…')}
      </div>
    )
  if (!days.length) return <div className="py-12 text-center text-sm text-slate-500">{L("Bu davrda ishlab chiqarish yozuvi yo'q.", 'За этот период записей о производстве нет.', 'No production records in this period.')}</div>

  // totals of the rows: the same sums as the window's figures (unknown stays unknown)
  const sumOf = (pick: (d: ProductionDay) => number | null) => {
    const v = days.map(pick).filter((x): x is number => x !== null)
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100 : null
  }
  const groupSum = (k: 'outputKg' | 'brakKg') => sumOf((d) => (d.groups.some((g) => g[k] !== null) ? d.groups.reduce((n, g) => n + (g[k] || 0), 0) : null))
  const brakBase = sumOf((d) => (d.groups.some((g) => g.brakKg !== null) ? d.groups.reduce((n, g) => n + (g.brakKg !== null ? g.rawKg || 0 : 0), 0) : null))
  const totalBrak = groupSum('brakKg')
  const totalBrakPct = totalBrak !== null && brakBase ? Math.round((totalBrak / brakBase) * 1000) / 10 : null
  const anyShared = days.some((d) => d.groups.some((g) => g.shared))

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-750">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:bg-dark-850">
            <tr>
              <th className="px-3 py-2.5 text-left">{L('Sana', 'Дата', 'Date')}</th>
              <th className="px-3 py-2.5 text-right">{L('Sexga berildi', 'Выдано в цех', 'Issued')}</th>
              <th className="px-3 py-2.5 text-left">{L('Qaysi partiyadan (FIFO)', 'Из каких партий (FIFO)', 'From batches (FIFO)')}</th>
              <th className="px-3 py-2.5 text-left">{L('Tayyor mahsulot', 'Готовая продукция', 'Finished product')}</th>
              <th className="px-3 py-2.5 text-right">{L('Xomashyo', 'Сырьё', 'Raw used')}</th>
              <th className="px-3 py-2.5 text-right">{L('Chiqdi', 'Выпуск', 'Output')}</th>
              <th className="px-3 py-2.5 text-right">{L('Brak', 'Брак', 'Brak')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 align-top dark:divide-dark-800">
            {days.slice(0, shown).map((d) => (
              <tr key={d.date} className="text-slate-700 dark:text-slate-200">
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{dmy(d.date)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono">{qty(d.issued)}</td>
                <td className="px-3 py-2.5">
                  <div className="space-y-1">
                    {d.batches.map((b, i) => (
                      <div key={i} className="text-xs leading-snug">
                        <span className="font-bold text-slate-800 dark:text-slate-100">{b.batch ? `№${b.batch}` : L('Partiya yozilmagan', 'Партия не указана', 'No batch')}</span>
                        <span className="text-slate-500"> · {supplier(b.supplier)} · {dmy(b.arrivalDate)}</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300"> · {qty(b.kg)}</span>
                      </div>
                    ))}
                    {d.unallocatedKg > 0 && (
                      <div className="text-xs text-slate-400">
                        {L('Oldingi qoldiqdan', 'Из прежнего остатка', 'From earlier stock')} · {qty(d.unallocatedKg)}
                      </div>
                    )}
                    {!d.batches.length && !d.unallocatedKg && <span className="text-slate-300">—</span>}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  {d.groups.length ? (
                    d.groups.map((g) => (
                      <div key={g.id} className="text-xs font-semibold leading-5">
                        {groupName(g.id)}
                        {g.shared && <span className="font-normal text-slate-400"> · {L('umumiy', 'общий', 'shared')}</span>}
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{d.groups.map((g) => <div key={g.id} className="text-xs leading-5">{qty(g.rawKg)}</div>)}</td>
                <td className="px-3 py-2.5 text-right font-mono">{d.groups.map((g) => <div key={g.id} className="text-xs leading-5">{qty(g.outputKg)}</div>)}</td>
                <td className="px-3 py-2.5 text-right font-mono text-red-600 dark:text-red-400">
                  {d.groups.map((g) => (
                    <div key={g.id} className="text-xs leading-5">
                      {g.brakKg === null ? '—' : `${qty(g.brakKg)} · ${num(g.brakPercent)}%`}
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-dark-700 dark:bg-dark-850 dark:text-white">
            <tr>
              <td className="px-3 py-2.5">
                {L('Jami', 'Итого', 'Total')} <span className="text-[11px] font-semibold text-slate-400">· {days.length} {L('kun', 'дн.', 'days')}</span>
              </td>
              <td className="px-3 py-2.5 text-right font-mono">{qty(sumOf((d) => d.issued))}</td>
              <td className="px-3 py-2.5" />
              <td className="px-3 py-2.5" />
              <td className="px-3 py-2.5" />
              <td className="px-3 py-2.5 text-right font-mono">{qty(groupSum('outputKg'))}</td>
              <td className="px-3 py-2.5 text-right font-mono text-red-600 dark:text-red-400">{totalBrak === null ? '—' : `${qty(totalBrak)} · ${num(totalBrakPct)}%`}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {shown < days.length && (
        <div className="text-center">
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-emerald-500 dark:border-dark-700 dark:bg-dark-850 dark:text-slate-200">
            {L(`Yana ko'rsatish (${days.length - shown} kun qoldi)`, `Показать ещё (осталось ${days.length - shown} дн.)`, `Show more (${days.length - shown} days left)`)}
          </button>
        </div>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {L(
          "Partiyalar hisob-kitob (FIFO): sexga berilgan xomashyo eng avval kelgan partiyadan olingan deb hisoblanadi. Brak — o'sha kuni xomashyo ham, tayyor mahsulot ham yozilgan bo'lsa.",
          'Партии — расчёт (FIFO): выданное в цех сырьё считается взятым из самой ранней партии. Брак — когда в этот день записаны и сырьё, и готовая продукция.',
          'Batches are a calculation (FIFO): raw issued to the shop is taken from the oldest delivery first. Brak is shown when both the raw used and the output are recorded that day.',
        )}
        {anyShared &&
          ' ' +
            L(
              "«Umumiy» — bir nechta xomashyodan bitta tayyor mahsulot: xomashyo ustunida ularning hammasi.",
              '«Общий» — один готовый продукт из нескольких видов сырья: в столбце сырья — все они.',
              "'Shared': one finished product of several raw materials; the raw column holds all of them.",
            )}
      </p>
    </div>
  )
}
