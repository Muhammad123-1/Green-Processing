'use client'

/**
 * Medosmotr sheet: every employee is examined every 6 months. Each row is coloured by the status the
 * database calculated (GREEN < 4.5 months, YELLOW from 4.5, RED from 5, EXPIRED from 6). The list is the
 * same Excel-like sheet as the other journals: type in a cell, it is saved when the cell is left.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { btn } from '@/components/degustatsiya/journal/JournalPage'
import SheetTable, { type SheetColumn } from '@/components/degustatsiya/journal/SheetTable'
import { elapsedMonthsDays, type MedicalExamStatus } from '@/lib/medicalExamStatus'

export interface MedicalExamRow {
  id: number
  orderNumber?: number | null
  fullName: string
  department: string
  position: string
  examDate: string
  lastExamDate: string | null
  nextExamDate: string | null
  bloodPressure?: string | null
  conclusion?: string | null
  status: MedicalExamStatus
  isDriver: boolean
  signature?: string | null
  nurseSignature?: string | null
  notes?: string | null
}

const DEPARTMENTS = ['Цех', 'Кухня', 'Логистика', 'АУП и ИТР']
const CONCLUSIONS = ['Соғлом, рухсат', 'Назоратда', 'Шифокор маслаҳати керак']
const NURSE_KEY = 'gp_medosmotr_nurse_signature'

const tashkentToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '')
const human = (ymd: string) => (ymd ? ymd.split('-').reverse().join('.') : '—')

const inputCls =
  'min-h-12 px-4 py-2.5 rounded-lg border-2 border-slate-400 bg-white text-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-600'

const ROW: Record<MedicalExamStatus, string> = {
  GREEN: '',
  YELLOW: 'bg-amber-100 dark:bg-amber-900/30',
  RED: 'bg-red-100 dark:bg-red-950/40',
  EXPIRED: 'bg-red-200 dark:bg-red-900/50',
  NO_DATE: 'bg-slate-100 dark:bg-slate-800',
}
const BADGE: Record<MedicalExamStatus, string> = {
  GREEN: 'bg-emerald-50 text-emerald-900 border-emerald-500',
  YELLOW: 'bg-amber-300 text-amber-950 border-amber-500',
  RED: 'bg-red-600 text-white border-red-700',
  EXPIRED: 'bg-red-800 text-white border-red-900',
  NO_DATE: 'bg-white text-slate-800 border-slate-400',
}

const blank = (department: string) => {
  let nurse = ''
  try {
    nurse = localStorage.getItem(NURSE_KEY) || ''
  } catch {}
  return { fullName: '', department: department !== 'ALL' ? department : '', position: '', lastExamDate: tashkentToday(), bloodPressure: '', conclusion: '', isDriver: '', nurseSignature: nurse, signature: '' }
}

export default function MedicalExamContent() {
  const { formatDual: t } = useLanguage()
  const [items, setItems] = useState<MedicalExamRow[]>([])
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [today, setToday] = useState(tashkentToday)
  const [filter, setFilter] = useState<'ALL' | 'ATTENTION' | MedicalExamStatus>('ATTENTION')
  const [department, setDepartment] = useState('ALL')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [newRow, setNewRow] = useState<Record<string, string> | null>(null)
  const newRowRef = useRef<HTMLTableRowElement | null>(null)

  const label: Record<MedicalExamStatus, string> = {
    GREEN: t('Muddati bor', 'В норме', 'Valid'),
    YELLOW: t('Sariq: 4.5 oy o‘tdi', 'Жёлтый: 4.5 мес', 'Yellow: 4.5 months'),
    RED: t('Qizil: 5 oy o‘tdi', 'Красный: 5 мес', 'Red: 5 months'),
    EXPIRED: t('Muddati o‘tgan (6 oydan ko‘p)', 'Просрочен (более 6 мес)', 'Overdue (over 6 months)'),
    NO_DATE: t('Sana yo‘q yoki xato', 'Нет даты', 'No valid date'),
  }

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const qs = new URLSearchParams({ status: filter, department })
      if (search.trim()) qs.set('search', search.trim())
      const res = await fetch(`/api/medosmotr?${qs}`, { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) throw new Error(json.error || '')
      setItems(json.items || [])
      setSummary(json.summary || {})
      if (json.today) setToday(json.today)
    } catch (e: any) {
      setLoadError(t("Ro'yxatni yuklab bo'lmadi", 'Не удалось загрузить', 'Could not load') + (e?.message ? `: ${e.message}` : ''))
    } finally {
      setLoading(false)
    }
  }, [filter, department, search, t])

  useEffect(() => {
    const h = setTimeout(load, search ? 300 : 0)
    return () => clearTimeout(h)
  }, [load, search])

  useEffect(() => {
    setNewRow(blank(department))
  }, [department])

  const send = async (method: 'POST' | 'PUT', body: Record<string, unknown>) => {
    const res = await fetch('/api/medosmotr', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success) throw new Error(json.error || t('Saqlashda xatolik', 'Ошибка сохранения', 'Save error'))
    return json
  }
  const value = (key: string, v: string) => (key === 'isDriver' ? v === 'true' : v)

  const saveCell = async (row: MedicalExamRow, key: string, v: string) => {
    try {
      await send('PUT', { id: row.id, [key]: value(key, v) })
    } catch (e: any) {
      toast.error(e.message)
      throw e
    }
    if (key === 'nurseSignature' && v) {
      try {
        localStorage.setItem(NURSE_KEY, v)
      } catch {}
    }
    await load() // the database recalculates the colour
  }

  const create = async (values: Record<string, string>) => {
    const body: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(values)) body[k] = value(k, v)
    await send('POST', body)
    try {
      if (values.nurseSignature) localStorage.setItem(NURSE_KEY, values.nurseSignature)
    } catch {}
    toast.success(t('Saqlandi', 'Сохранено', 'Saved'))
    setNewRow(blank(department))
    await load()
  }

  /** a new exam today: date = today, the measurements are entered again in the row */
  const examinedToday = async (r: MedicalExamRow) => {
    if (!window.confirm(t(`${r.fullName} bugun ko'rikdan o'tdimi? Bosim va xulosani qatorda qayta yozing.`, `${r.fullName} прошёл осмотр сегодня?`, `${r.fullName} examined today?`))) return
    try {
      await send('PUT', { id: r.id, lastExamDate: today, bloodPressure: '', conclusion: '' })
      toast.success(t("Ko'rik sanasi bugunga o'zgardi — bosim va xulosani kiriting", 'Дата осмотра — сегодня; введите давление и заключение', 'Exam date set to today — enter pressure and conclusion'))
      await load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const remove = async (r: MedicalExamRow) => {
    if (!window.confirm(t(`${r.fullName} ro'yxatdan o'chirilsinmi?`, `Удалить ${r.fullName}?`, `Delete ${r.fullName}?`))) return
    const res = await fetch(`/api/medosmotr?id=${r.id}`, { method: 'DELETE' })
    if (!res.ok) return toast.error(t("O'chirib bo'lmadi", 'Не удалось удалить', 'Could not delete'))
    toast.success(t("O'chirildi", 'Удалено', 'Deleted'))
    await load()
  }

  const columns = useMemo<SheetColumn[]>(
    () => [
      { key: 'fullName', header: 'Ф.И.О. работника', type: 'text', required: true, width: '17rem' },
      { key: 'department', header: 'Бўлинма', type: 'select', required: true, width: '9rem', options: DEPARTMENTS.map((d) => ({ value: d, label: d })) },
      { key: 'position', header: 'Лавозими', type: 'text', required: true, width: '11rem' },
      { key: 'isDriver', header: 'Ҳайдовчи', type: 'checkbox', width: '6rem' },
      { key: 'lastExamDate', header: 'Охирги кўрик санаси', type: 'date', required: true, width: '11rem' },
      {
        key: 'elapsed',
        header: 'Ўтган вақт',
        type: 'readonly',
        width: '8rem',
        render: (r: MedicalExamRow) => {
          const el = r.lastExamDate ? elapsedMonthsDays(day(r.lastExamDate), today) : null
          return el ? `${el.months} ${t('oy', 'мес', 'mo')} ${el.days} ${t('kun', 'дн', 'd')}` : '—'
        },
      },
      {
        key: 'nextExamDate',
        header: 'Кейинги кўрик',
        type: 'readonly',
        width: '8rem',
        render: (r: MedicalExamRow) => <b>{human(day(r.nextExamDate))}</b>,
      },
      {
        key: 'status',
        header: 'Ҳолати',
        type: 'readonly',
        width: '12rem',
        render: (r: MedicalExamRow) => <span className={`inline-block px-2 py-1 rounded border-2 font-semibold ${BADGE[r.status] || ''}`}>{label[r.status] || r.status}</span>,
      },
      { key: 'bloodPressure', header: 'А/Д', type: 'text', width: '7rem' },
      { key: 'conclusion', header: 'Хулоса', type: 'text', width: '13rem', suggestions: CONCLUSIONS },
      { key: 'nurseSignature', header: 'Ҳамшира имзоси', type: 'text', width: '10rem' },
      { key: 'signature', header: 'Ходим имзоси', type: 'text', width: '10rem' },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today, t]
  )

  const sheetRows = useMemo(() => items.map((r) => ({ ...r, lastExamDate: day(r.lastExamDate) || null, isDriver: r.isDriver })), [items])

  const attention = (summary.YELLOW || 0) + (summary.RED || 0) + (summary.EXPIRED || 0) + (summary.NO_DATE || 0)
  const cards: Array<{ key: typeof filter; text: string; n: number; cls: string }> = [
    { key: 'ATTENTION', text: t("E'tibor kerak", 'Требуют внимания', 'Need attention'), n: attention, cls: 'border-slate-900 dark:border-white' },
    { key: 'EXPIRED', text: t('Muddati o‘tgan', 'Просрочены', 'Overdue'), n: summary.EXPIRED || 0, cls: 'border-red-800 bg-red-200' },
    { key: 'RED', text: t('Qizil (5 oy)', 'Красные (5 мес)', 'Red (5 mo)'), n: summary.RED || 0, cls: 'border-red-600 bg-red-100' },
    { key: 'YELLOW', text: t('Sariq (4.5 oy)', 'Жёлтые (4.5 мес)', 'Yellow (4.5 mo)'), n: summary.YELLOW || 0, cls: 'border-amber-500 bg-amber-100' },
    { key: 'GREEN', text: t('Yashil', 'Зелёные', 'Green'), n: summary.GREEN || 0, cls: 'border-emerald-600 bg-white' },
    { key: 'ALL', text: t('Hammasi', 'Все', 'All'), n: summary.total || 0, cls: 'border-slate-300 bg-white' },
  ]

  return (
    <div className="max-w-[110rem] mx-auto space-y-5 pb-16 text-lg text-slate-900 dark:text-slate-100">
      <div className="no-print space-y-5">
        <div>
          <h1 className="text-3xl font-bold">{t("Xodimlarning tibbiy ko'rigi", 'Медосмотр сотрудников', 'Staff medical exams')}</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-400">
            {t(
              "Har 6 oyda bir marta. 4.5 oy o'tganda sariq, 5 oy o'tganda qizil bo'ladi.",
              'Раз в 6 месяцев. Через 4.5 месяца — жёлтый, через 5 — красный.',
              'Every 6 months. Yellow after 4.5 months, red after 5.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {cards.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={`text-left rounded-lg border-2 border-l-8 p-3 cursor-pointer text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${c.cls} ${filter === c.key ? 'ring-4 ring-slate-400' : ''}`}
            >
              <div className="text-3xl font-bold">{c.n}</div>
              <div className="text-base">{c.text}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Ism bo‘yicha qidirish', 'Поиск по имени', 'Search by name')} className={`${inputCls} flex-1 min-w-[14rem]`} />
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className={inputCls} aria-label="Bo'lim">
            <option value="ALL">{t("Barcha bo'limlar", 'Все подразделения', 'All departments')}</option>
            {DEPARTMENTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <button type="button" className={btn.primary} onClick={() => newRowRef.current?.scrollIntoView({ block: 'center' })}>
            + {t("Xodim qo'shish", 'Добавить сотрудника', 'Add employee')}
          </button>
          <button type="button" className={btn.secondary} onClick={() => window.print()} disabled={!items.length}>
            {t('Chop etish', 'Печать', 'Print')}
          </button>
        </div>

        {loading && <p className="text-slate-600">{t('Yuklanmoqda…', 'Загрузка…', 'Loading…')}</p>}
        {loadError ? (
          <div role="alert" className="rounded-lg border-2 border-red-300 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-red-800">{loadError}</span>
            <button type="button" className={btn.secondary} onClick={load}>
              {t('Qayta urinish', 'Повторить', 'Retry')}
            </button>
          </div>
        ) : (
          <SheetTable
            columns={columns}
            rows={sheetRows}
            numberOf={(_r, i) => i + 1}
            newRow={newRow}
            setNewRow={setNewRow}
            newRowRef={newRowRef}
            onSaveCell={saveCell}
            onCreate={create}
            onRemove={remove}
            rowClassName={(r) => ROW[r.status as MedicalExamStatus] || ''}
            rowActions={(r) => (
              <button
                type="button"
                onClick={() => examinedToday(r)}
                className="block w-full min-h-10 px-2 rounded-md bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 cursor-pointer"
              >
                {t("Bugun o'tdi", 'Прошёл сегодня', 'Examined today')}
              </button>
            )}
            texts={{
              actions: t('Amal', 'Действие', 'Action'),
              add: t("Qo'shish", 'Добавить', 'Add'),
              adding: t('Saqlanmoqda…', 'Сохранение…', 'Saving…'),
              remove: t("O'chirish", 'Удалить', 'Delete'),
              required: t("to'ldirilishi shart", 'обязательно', 'required'),
              saveError: t('Saqlashda xatolik', 'Ошибка сохранения', 'Save error'),
              newRowHint: t(
                "Katakni bosib yozing — katakdan chiqqanda bazaga saqlanadi va rang qayta hisoblanadi. Yangi xodim uchun yashil qatorni to'ldirib «Qo'shish»ni bosing.",
                'Пишите прямо в ячейку — сохраняется при выходе, цвет пересчитывается. Новый сотрудник — зелёная строка и «Добавить».',
                'Type in a cell — it is saved when you leave it and the colour is recalculated. New employee: fill the green row and press Add.'
              ),
            }}
          />
        )}
      </div>

      <div className="hidden print:block text-black text-[10pt]">
        <h1 className="text-center text-[14pt] font-bold">Ходимларни даврий тиббий кўрикдан ўтказиш рўйхати</h1>
        <p className="text-center mb-3">{human(today)}</p>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {['№', 'Ф.И.Ш.', 'Бўлинма', 'Лавозим', 'Охирги кўрик', 'Кейинги кўрик', 'А/Д', 'Хулоса', 'Ҳолат'].map((h) => (
                <th key={h} className="border border-black p-1 text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((r, i) => (
              <tr key={r.id}>
                <td className="border border-black p-1">{i + 1}</td>
                <td className="border border-black p-1">{r.fullName}</td>
                <td className="border border-black p-1">{r.department}</td>
                <td className="border border-black p-1">{r.position}</td>
                <td className="border border-black p-1">{human(day(r.lastExamDate))}</td>
                <td className="border border-black p-1">{human(day(r.nextExamDate))}</td>
                <td className="border border-black p-1">{r.bloodPressure || ''}</td>
                <td className="border border-black p-1">{r.conclusion || ''}</td>
                <td className="border border-black p-1">{label[r.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
