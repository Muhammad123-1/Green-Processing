'use client'

/** The storekeeper's daily plan: what to give to the shop today, how much, and «Berildi». Each press adds up. */
import React, { useCallback, useRef, useState } from 'react'
import { CalendarCheck, Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { materialName, parseQty } from '@/lib/chainControl'
import { INPUT, api, fmtQty, newKey, usePolled } from '@/components/chain/chainClient'
import PlanIssueList, { ConfirmBadge, type PlanIssueView } from './PlanIssueList'

type Material = PlanIssueView['materials'][number]
const COLS = 'sm:grid-cols-[1.4fr_1fr_1fr_minmax(280px,1.6fr)]'

function MaterialRow({ m, date, confirmed, onSaved }: { m: Material; date: string; /** null = nothing handed over from the plan today */ confirmed: boolean | null; onSaved: () => Promise<void> }) {
  const { lang, formatDual } = useLanguage()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [sure, setSure] = useState(false)
  // one key per amount typed: if the answer is lost, pressing again does not add it twice
  const key = useRef(newKey())
  const kg = formatDual('kg', 'кг', 'kg')
  const qty = parseQty(text)
  const name = materialName(m.field, m.material, lang === 'ru')
  const issued = m.issuedKg ?? 0
  const known = m.needKg != null && !m.partial
  const total = issued + (qty ?? 0)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (qty == null) {
      toast.error(formatDual('Miqdorni kiriting', 'Введите количество', 'Enter the amount'))
      return
    }
    // well over the plan is usually a typing mistake: ask once
    if (known && total > m.needKg! * 1.2 + 1 && !sure) {
      setSure(true)
      return
    }
    setSaving(true)
    try {
      await api('/api/production/plan-issue', { date, field: m.field, qty }, { key: key.current })
      key.current = newKey()
      setText('')
      setSure(false)
      toast.success(formatDual(`${name}: ${fmtQty(qty)} kg sexga berildi`, `${name}: ${fmtQty(qty)} кг выдано в цех`, `${name}: ${fmtQty(qty)} kg given to the shop`))
      await onSaved()
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className={`grid grid-cols-2 items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5 ${COLS}`}>
      <span className="col-span-2 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white sm:col-span-1">
        {name}
        {known && issued >= m.needKg! && <Check size={17} className="text-emerald-600" aria-label={formatDual('Berib bo‘lindi', 'Выдано', 'Done')} />}
      </span>
      <span className="text-sm sm:text-right">
        <span className="block text-xs text-slate-500 sm:hidden">{formatDual('Berilishi kerak', 'Нужно выдать', 'To give')}</span>
        {m.needKg == null ? (
          <span className="text-slate-500">{formatDual("miqdori noma'lum", 'количество неизвестно', 'amount unknown')}</span>
        ) : (
          <b className="text-base tabular-nums text-slate-900 dark:text-white">
            {m.partial && '≥ '}
            {fmtQty(m.needKg)} {kg}
          </b>
        )}
      </span>
      <span className="text-sm sm:text-right">
        <span className="block text-xs text-slate-500 sm:hidden">{formatDual('Bugun berildi', 'Выдано сегодня', 'Given today')}</span>
        {m.issuedKg == null ? (
          <span className="text-slate-400">—</span>
        ) : (
          <b className={`text-base tabular-nums ${issued ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
            {fmtQty(issued)} {kg}
          </b>
        )}
        {confirmed != null && (
          <span className="mt-1 block">
            <ConfirmBadge confirmed={confirmed} />
          </span>
        )}
      </span>
      {m.field ? (
        <form onSubmit={save} className="col-span-2 sm:col-span-1">
          <div className="flex gap-2">
            <input
              className={`${INPUT} min-w-0 flex-1 text-right tabular-nums`}
              inputMode="decimal"
              value={text}
              aria-label={`${name}, ${kg}`}
              placeholder={kg}
              onChange={(e) => {
                setText(e.target.value)
                setSure(false)
                key.current = newKey()
              }}
            />
            <button
              disabled={saving || !text.trim()}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${sure ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {sure ? formatDual('Ha, berildi', 'Да, выдано', 'Yes, given') : formatDual('Berildi', 'Выдано', 'Given')}
            </button>
          </div>
          {sure && (
            <p className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              {formatDual(`Jami ${fmtQty(total)} kg bo'ladi — rejadan ko'p. To'g'rimi?`, `Всего будет ${fmtQty(total)} кг — больше плана. Верно?`, `That makes ${fmtQty(total)} kg, more than planned. Correct?`)}
            </p>
          )}
        </form>
      ) : (
        <span className="col-span-2 text-sm text-slate-500 sm:col-span-1">{formatDual('Chiqim sahifasida yoziladi', 'Записывается на странице «Расход»', 'Written on the Outbound page')}</span>
      )}
    </li>
  )
}

export default function PlanIssueBoard() {
  const { formatDual } = useLanguage()
  const load = useCallback(() => api<PlanIssueView>('/api/production/plan-issue'), [])
  const { data, error, reload } = usePolled(load, 30)

  if (!data) {
    return error ? (
      <EmptyState icon={CalendarCheck} title={error} />
    ) : (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 size={18} className="animate-spin" /> {formatDual('Yuklanmoqda...', 'Загрузка...', 'Loading...')}
      </div>
    )
  }
  return (
    <div className="space-y-4 pb-12">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        {data.materials.length ? (
          <>
            <div className={`hidden gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-500 dark:border-dark-750 dark:bg-dark-850 sm:grid ${COLS}`}>
              <span>
                {formatDual('Mahsulot', 'Продукт', 'Product')} · {data.date.split('-').reverse().join('.')}
              </span>
              <span className="text-right">{formatDual('Berilishi kerak', 'Нужно выдать', 'To give')}</span>
              <span className="text-right">{formatDual('Bugun berildi', 'Выдано сегодня', 'Given today')}</span>
              <span>{formatDual('Hozir berilyapti', 'Выдаётся сейчас', 'Giving now')}</span>
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-dark-800">
              {data.materials.map((m) => {
                const given = data.issues.filter((i) => i.date === data.date && i.field === m.field && !i.rejectedAt)
                return <MaterialRow key={m.field ?? m.material} m={m} date={data.date} confirmed={given.length ? given.every((i) => i.confirmedAt) : null} onSaved={reload} />
              })}
            </ul>
          </>
        ) : data.hasPlan ? (
          <EmptyState icon={CalendarCheck} title={formatDual('Bugungi rejada beriladigan mahsulot yo‘q', 'В сегодняшнем плане нечего выдавать', 'Nothing to give in today’s plan')} />
        ) : (
          <EmptyState icon={CalendarCheck} title={formatDual('Bugunga reja hali yuklanmagan', 'План на сегодня ещё не загружен', 'No plan for today yet')}>
            {formatDual('Rejani ishlab chiqarish yuklaydi — shundan keyin mahsulotlar shu yerda chiqadi.', 'План загружает производство — после этого продукты появятся здесь.', 'Production uploads the plan; the products appear here afterwards.')}
          </EmptyState>
        )}
      </section>
      <PlanIssueList issues={data.issues} today={data.date} />
    </div>
  )
}
