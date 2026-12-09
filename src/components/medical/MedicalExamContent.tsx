'use client'

/**
 * Medosmotr sheet: every employee is examined every 6 months. Each row is coloured by the status the
 * database calculated: no colour under 5 months, light red from 5 months, bright red (listed first) once
 * 6 months have passed. The last-exam date is picked in the calendar of its cell and saved at once.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { btn } from '@/components/degustatsiya/journal/JournalPage'
import SheetTable, { type SheetColumn } from '@/components/degustatsiya/journal/SheetTable'
import { addMonthsYmd, elapsedMonthsDays, EXAM_PERIOD_MONTHS, type MedicalExamStatus } from '@/lib/medicalExamStatus'
import PrintSheet from '@/components/degustatsiya/journal/PrintSheet'
import MedicalPrintDialog from './MedicalPrintDialog'
import { MEDICAL_STATUS_TEXT, SANPIN_SHEETS } from '@/lib/sanpinSheets'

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
const CONCLUSIONS = ['Соғлом, рухсат', 'Назоратда', 'А/Д назорати', 'Шифокор маслаҳати керак']
const NURSE_KEY = 'gp_medosmotr_nurse_signature'

const tashkentToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '')
const human = (ymd: string) => (ymd ? ymd.split('-').reverse().join('.') : '—')

const inputCls =
  'min-h-9 px-4 py-2.5 rounded-lg border border-slate-400 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-600'

const ROW: Record<MedicalExamStatus, string> = {
  GREEN: '',
  RED: 'bg-red-50 dark:bg-red-950/30',
  EXPIRED: 'bg-red-300 dark:bg-red-800/70',
  NO_DATE: 'bg-slate-100 dark:bg-slate-800',
}
const BADGE: Record<MedicalExamStatus, string> = {
  GREEN: 'bg-emerald-50 text-emerald-900 border-emerald-500',
  RED: 'bg-red-100 text-red-800 border-red-300',
  EXPIRED: 'bg-red-600 text-white border-red-700',
  NO_DATE: 'bg-white text-slate-800 border-slate-400',
}

const blank = (department: string) => {
  let nurse = ''
  try {
    nurse = localStorage.getItem(NURSE_KEY) || ''
  } catch {}
  return { fullName: '', department: department !== 'ALL' ? department : '', position: '', lastExamDate: tashkentToday(), bloodPressure: '', conclusion: '', nurseSignature: nurse, signature: '' }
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
  const [printOpen, setPrintOpen] = useState(false)
  /** what the nurse chose in the print window; null = the sheet follows the screen (browser menu print) */
  const [printSel, setPrintSel] = useState<{ rows: MedicalExamRow[]; statuses: MedicalExamStatus[]; department: string } | null>(null)

  // Ctrl+P / Cmd+P also goes through the window, so the nurse always picks whom to print
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setPrintOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // print once the chosen rows are on the (hidden) print sheet; afterwards the sheet follows the screen again
  useEffect(() => {
    if (!printSel) return
    const done = () => setPrintSel(null)
    window.addEventListener('afterprint', done)
    const h = requestAnimationFrame(() => window.print())
    return () => {
      cancelAnimationFrame(h)
      window.removeEventListener('afterprint', done)
    }
  }, [printSel])
  const newRowRef = useRef<HTMLTableRowElement | null>(null)

  const label: Record<MedicalExamStatus, string> = {
    GREEN: t('Muddati bor', 'В норме', 'Valid'),
    RED: t('Muddati yaqin (5 oy o‘tdi)', 'Срок близко (5 мес)', 'Due soon (5 months)'),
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

  const saveCell = async (row: MedicalExamRow, key: string, v: string) => {
    try {
      await send('PUT', { id: row.id, [key]: v })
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
    for (const [k, v] of Object.entries(values)) body[k] = v
    await send('POST', body)
    try {
      if (values.nurseSignature) localStorage.setItem(NURSE_KEY, values.nurseSignature)
    } catch {}
    toast.success(t('Saqlandi', 'Сохранено', 'Saved'))
    setNewRow(blank(department))
    await load()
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
      { key: 'lastExamDate', header: 'Охирги кўрик санаси', type: 'date', required: true, width: '11rem' },
      {
        key: 'remaining',
        header: 'Қолган вақт',
        type: 'readonly',
        width: '9rem',
        // counted from the date the nurse set, even a future one: time left until the next exam
        render: (r: MedicalExamRow) => {
          const last = day(r.lastExamDate)
          if (!last) return '—'
          const next = addMonthsYmd(last, EXAM_PERIOD_MONTHS)
          const span = (p: { months: number; days: number }) =>
            [p.months ? `${p.months} ${t('oy', 'мес', 'mo')}` : '', p.days || !p.months ? `${p.days} ${t('kun', 'дн', 'd')}` : ''].filter(Boolean).join(' ')
          const left = elapsedMonthsDays(today, next)
          if (left && today < next) return `${span(left)} ${t('qoldi', 'осталось', 'left')}`
          if (today === next) return <b className="text-red-700 dark:text-red-300">{t('Bugun tugaydi', 'Истекает сегодня', 'Due today')}</b>
          const over = elapsedMonthsDays(next, today)
          return <b className="text-red-700 dark:text-red-300">{over ? `${span(over)} ${t("o'tib ketdi", 'просрочено', 'overdue')}` : '—'}</b>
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
        render: (r: MedicalExamRow) => <span className={`inline-block px-2 py-1 rounded border font-semibold ${BADGE[r.status] || ''}`}>{label[r.status] || r.status}</span>,
      },
      { key: 'bloodPressure', header: 'А/Д', type: 'text', width: '7rem' },
      { key: 'conclusion', header: 'Хулоса', type: 'text', width: '13rem', suggestions: CONCLUSIONS },
      { key: 'nurseSignature', header: 'Ҳамшира имзоси', type: 'text', width: '10rem' },
      { key: 'signature', header: 'Ходим имзоси', type: 'text', width: '10rem' },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today, t]
  )

  const sheetRows = useMemo(() => items.map((r) => ({ ...r, lastExamDate: day(r.lastExamDate) || null })), [items])

  const attention = (summary.RED || 0) + (summary.EXPIRED || 0) + (summary.NO_DATE || 0)
  const cards: Array<{ key: typeof filter; text: string; n: number; cls: string }> = [
    { key: 'ATTENTION', text: t("E'tibor kerak", 'Требуют внимания', 'Need attention'), n: attention, cls: 'border-slate-900 dark:border-white' },
    { key: 'EXPIRED', text: t('Muddati o‘tgan', 'Просрочены', 'Overdue'), n: summary.EXPIRED || 0, cls: 'border-red-700 bg-red-300' },
    { key: 'RED', text: t('Muddati yaqin (5 oy o‘tdi)', 'Срок близко (5 мес)', 'Due soon (5 mo)'), n: summary.RED || 0, cls: 'border-red-400 bg-red-50' },
    { key: 'GREEN', text: t('Yashil', 'Зелёные', 'Green'), n: summary.GREEN || 0, cls: 'border-emerald-600 bg-white' },
    { key: 'ALL', text: t('Hammasi', 'Все', 'All'), n: summary.total || 0, cls: 'border-slate-300 bg-white' },
  ]

  return (
    <div className="max-w-[110rem] mx-auto space-y-4 pb-16 text-sm text-slate-900 dark:text-slate-100">
      <div className="no-print space-y-4">
        <h1 className="text-xl font-bold">{t("Xodimlarning tibbiy ko'rigi", 'Медосмотр сотрудников', 'Staff medical exams')}</h1>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {cards.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={`text-left rounded-lg border border-l-4 p-3 cursor-pointer text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${c.cls} ${filter === c.key ? 'ring-2 ring-slate-400' : ''}`}
            >
              <div className="text-xl font-bold">{c.n}</div>
              <div className="text-sm">{c.text}</div>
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
          <button type="button" className={btn.secondary} onClick={() => setPrintOpen(true)}>
            {t('Chop etish', 'Печать', 'Print')}
          </button>
          <a className={btn.secondary} href={`/api/sanpin/export?date=${today}&period=month&focus=medosmotr`}>
            {t('Excel (barcha jurnallar)', 'Excel (все журналы)', 'Excel (all journals)')}
          </a>
        </div>

        {loading && <p className="text-slate-600">{t('Yuklanmoqda…', 'Загрузка…', 'Loading…')}</p>}
        {loadError ? (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3">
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

      <MedicalPrintDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        departments={DEPARTMENTS}
        initialDepartment={department}
        initialStatuses={filter === 'ALL' ? ['EXPIRED', 'RED', 'GREEN', 'NO_DATE'] : filter === 'ATTENTION' ? ['EXPIRED', 'RED', 'NO_DATE'] : [filter]}
        label={{ ...label, GREEN: t("Yashil (muddati bor)", "Зелёные (срок не наступил)", "Green (not due)") }}
        onPrint={(rows, statuses, dept) => {
          setPrintOpen(false)
          setPrintSel({ rows, statuses, department: dept })
        }}
      />

      <PrintSheet
        title={SANPIN_SHEETS.medosmotr.title}
        subtitle={
          printSel
            ? [
                `${human(today)} ҳолатига`,
                printSel.statuses.length < 4 ? printSel.statuses.map((s) => MEDICAL_STATUS_TEXT[s]).join(', ') : '',
                printSel.department !== 'ALL' ? printSel.department : '',
              ].filter(Boolean).join(' · ')
            : `${human(today)} ҳолатига${filter !== 'ALL' ? ' · ' + (filter === 'ATTENTION' ? 'эътибор талаб қиладиганлар' : MEDICAL_STATUS_TEXT[filter] || filter) : ''}`
        }
        columns={SANPIN_SHEETS.medosmotr.columns.map((c) => ({ label: c.label, width: c.width, align: c.align }))}
        rows={(printSel?.rows ?? items).map((r) => SANPIN_SHEETS.medosmotr.columns.map((c) => c.value(r)))}
        rowTone={(i) => SANPIN_SHEETS.medosmotr.tone?.((printSel?.rows ?? items)[i]) || 'normal'}
        signatures={SANPIN_SHEETS.medosmotr.signatures}
      />
    </div>
  )
}
