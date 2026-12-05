'use client'

/**
 * Medosmotr: every employee is examined every 6 months. The colour of each person is calculated by the
 * database (GREEN < 4.5 months, YELLOW from 4.5, RED from 5, EXPIRED from 6). Large print, plain layout.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { btn } from '@/components/degustatsiya/journal/JournalPage'
import { elapsedMonthsDays, medicalExamStatus, addMonthsYmd, type MedicalExamStatus } from '@/lib/medicalExamStatus'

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
  'w-full min-h-12 px-4 py-2.5 rounded-lg border-2 border-slate-400 bg-white text-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-600'

const TONE: Record<MedicalExamStatus, { bar: string; badge: string }> = {
  GREEN: { bar: 'border-l-emerald-600', badge: 'bg-emerald-50 text-emerald-900 border-emerald-400' },
  YELLOW: { bar: 'border-l-amber-400', badge: 'bg-amber-100 text-amber-900 border-amber-400' },
  RED: { bar: 'border-l-red-600', badge: 'bg-red-50 text-red-800 border-red-400' },
  EXPIRED: { bar: 'border-l-red-800', badge: 'bg-red-700 text-white border-red-700' },
  NO_DATE: { bar: 'border-l-slate-400', badge: 'bg-slate-100 text-slate-800 border-slate-400' },
}

type Form = {
  id?: number
  fullName: string
  department: string
  position: string
  isDriver: boolean
  lastExamDate: string
  bloodPressure: string
  conclusion: string
  signature: string
  nurseSignature: string
  notes: string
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
  const [form, setForm] = useState<Form | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)

  const label: Record<MedicalExamStatus, string> = {
    GREEN: t('Muddati bor', 'В норме', 'Valid'),
    YELLOW: t('4.5 oy o‘tdi — tayyorlaning', '4.5 мес — подготовить', '4.5 months — prepare'),
    RED: t('5 oy o‘tdi — ko‘rikka yuboring', '5 мес — направить', '5 months — send to exam'),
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
      if (!res.ok || !json.success) throw new Error(json.error || 'error')
      setItems(json.items || [])
      setSummary(json.summary || {})
      if (json.today) setToday(json.today)
    } catch (e: any) {
      setLoadError(t("Ro'yxatni yuklab bo'lmadi", 'Не удалось загрузить', 'Could not load') + (e?.message && e.message !== 'error' ? `: ${e.message}` : ''))
    } finally {
      setLoading(false)
    }
  }, [filter, department, search, t])

  useEffect(() => {
    const h = setTimeout(load, search ? 300 : 0)
    return () => clearTimeout(h)
  }, [load, search])

  const nurse = () => {
    try {
      return localStorage.getItem(NURSE_KEY) || ''
    } catch {
      return ''
    }
  }

  const openNew = () => {
    setForm({ fullName: '', department: department !== 'ALL' ? department : '', position: '', isDriver: false, lastExamDate: today, bloodPressure: '', conclusion: '', signature: '', nurseSignature: nurse(), notes: '' })
    setFormError(null)
    setTimeout(() => formRef.current?.scrollIntoView({ block: 'start' }), 0)
  }

  /** edit; `examinedToday` starts a new exam: date = today, measurements entered again */
  const openEdit = (r: MedicalExamRow, examinedToday = false) => {
    setForm({
      id: r.id,
      fullName: r.fullName,
      department: r.department,
      position: r.position,
      isDriver: r.isDriver,
      lastExamDate: examinedToday ? today : day(r.lastExamDate),
      bloodPressure: examinedToday ? '' : r.bloodPressure || '',
      conclusion: examinedToday ? '' : r.conclusion || '',
      signature: examinedToday ? '' : r.signature || '',
      nurseSignature: examinedToday ? nurse() || r.nurseSignature || '' : r.nurseSignature || '',
      notes: r.notes || '',
    })
    setFormError(null)
    setTimeout(() => formRef.current?.scrollIntoView({ block: 'start' }), 0)
  }

  const save = async () => {
    if (!form || saving) return
    for (const [k, name] of [
      ['fullName', t('F.I.Sh.', 'Ф.И.О.', 'Full name')],
      ['department', t("Bo'lim", 'Подразделение', 'Department')],
      ['position', t('Lavozim', 'Должность', 'Position')],
      ['lastExamDate', t("Ko'rik sanasi", 'Дата осмотра', 'Exam date')],
    ] as const) {
      if (!String(form[k] || '').trim()) return setFormError(`${name}: ${t("to'ldirilishi shart", 'обязательно', 'required')}`)
    }
    setSaving(true)
    setFormError(null)
    try {
      const { id, ...values } = form
      const res = await fetch('/api/medosmotr', { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(id ? { id, ...values } : values) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) throw new Error(json.error || t('Saqlashda xatolik', 'Ошибка сохранения', 'Save error'))
      try {
        if (form.nurseSignature) localStorage.setItem(NURSE_KEY, form.nurseSignature)
      } catch {}
      toast.success(t('Saqlandi', 'Сохранено', 'Saved'))
      setForm(null)
      await load()
    } catch (e: any) {
      setFormError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (r: MedicalExamRow) => {
    if (!window.confirm(t(`${r.fullName} ro'yxatdan o'chirilsinmi?`, `Удалить ${r.fullName}?`, `Delete ${r.fullName}?`))) return
    const res = await fetch(`/api/medosmotr?id=${r.id}`, { method: 'DELETE' })
    if (!res.ok) return toast.error(t("O'chirib bo'lmadi", 'Не удалось удалить', 'Could not delete'))
    toast.success(t("O'chirildi", 'Удалено', 'Deleted'))
    await load()
  }

  const attention = (summary.YELLOW || 0) + (summary.RED || 0) + (summary.EXPIRED || 0) + (summary.NO_DATE || 0)
  const cards: Array<{ key: typeof filter; text: string; n: number; cls: string }> = [
    { key: 'ATTENTION', text: t("E'tibor kerak", 'Требуют внимания', 'Need attention'), n: attention, cls: 'border-slate-900 dark:border-white' },
    { key: 'EXPIRED', text: t('Muddati o‘tgan (6 oy)', 'Просрочены', 'Overdue'), n: summary.EXPIRED || 0, cls: 'border-red-800' },
    { key: 'RED', text: t('Qizil (5 oy)', 'Красные (5 мес)', 'Red (5 mo)'), n: summary.RED || 0, cls: 'border-red-600' },
    { key: 'YELLOW', text: t('Sariq (4.5 oy)', 'Жёлтые (4.5 мес)', 'Yellow (4.5 mo)'), n: summary.YELLOW || 0, cls: 'border-amber-400' },
    { key: 'GREEN', text: t('Yashil', 'Зелёные', 'Green'), n: summary.GREEN || 0, cls: 'border-emerald-600' },
    { key: 'ALL', text: t('Hammasi', 'Все', 'All'), n: summary.total || 0, cls: 'border-slate-300' },
  ]

  // preview of the colour in the form, same rule as the database
  const preview = form?.lastExamDate ? medicalExamStatus(form.lastExamDate, today) : null

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-16 text-lg text-slate-900 dark:text-slate-100">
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
              className={`text-left rounded-lg border-2 border-l-8 p-3 bg-white dark:bg-slate-900 cursor-pointer ${c.cls} ${filter === c.key ? 'ring-4 ring-slate-300 dark:ring-slate-600' : ''}`}
            >
              <div className="text-3xl font-bold">{c.n}</div>
              <div className="text-base">{c.text}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Ism bo‘yicha qidirish', 'Поиск по имени', 'Search by name')} className={`${inputCls.replace('w-full ', '')} flex-1 min-w-[14rem]`} />
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className={inputCls.replace('w-full ', 'w-auto ')} aria-label="Bo'lim">
            <option value="ALL">{t("Barcha bo'limlar", 'Все подразделения', 'All departments')}</option>
            {DEPARTMENTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <button type="button" className={btn.primary} onClick={openNew}>
            + {t("Xodim qo'shish", 'Добавить сотрудника', 'Add employee')}
          </button>
          <button type="button" className={btn.secondary} onClick={() => window.print()} disabled={!items.length}>
            {t('Chop etish', 'Печать', 'Print')}
          </button>
        </div>

        {form && (
          <div ref={formRef} className="rounded-lg border-2 border-emerald-700 bg-white dark:bg-slate-900 p-5 space-y-5 scroll-mt-4">
            <h2 className="text-2xl font-bold">{form.id ? t("Ko'rik ma'lumoti", 'Данные осмотра', 'Exam record') : t('Yangi xodim', 'Новый сотрудник', 'New employee')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label={t('F.I.Sh.', 'Ф.И.О.', 'Full name')} required wide>
                <input className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </Field>
              <Field label={t("Bo'lim", 'Подразделение', 'Department')} required>
                <select className={inputCls} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
                  <option value="">—</option>
                  {[...new Set([...DEPARTMENTS, form.department].filter(Boolean))].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('Lavozim', 'Должность', 'Position')} required>
                <input className={inputCls} value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
              </Field>
              <Field label={t("Oxirgi ko'rik sanasi", 'Дата последнего осмотра', 'Last exam date')} required>
                <input type="date" max={today} className={inputCls} value={form.lastExamDate} onChange={(e) => setForm({ ...form, lastExamDate: e.target.value })} />
                {preview && preview !== 'NO_DATE' && (
                  <p className="mt-1.5 text-base">
                    {t('Keyingi ko‘rik', 'Следующий осмотр', 'Next exam')}: <b>{human(addMonthsYmd(form.lastExamDate, 6))}</b> · <StatusBadge status={preview} text={label[preview]} />
                  </p>
                )}
              </Field>
              <Field label={t('Arterial bosim', 'Давление', 'Blood pressure')}>
                <input className={inputCls} placeholder="120/80" value={form.bloodPressure} onChange={(e) => setForm({ ...form, bloodPressure: e.target.value })} />
              </Field>
              <Field label={t('Xulosa', 'Заключение', 'Conclusion')} wide>
                <input className={inputCls} value={form.conclusion} onChange={(e) => setForm({ ...form, conclusion: e.target.value })} />
                <div className="flex flex-wrap gap-2 mt-2">
                  {CONCLUSIONS.map((c) => (
                    <button key={c} type="button" onClick={() => setForm({ ...form, conclusion: c })} className="px-3 py-2 rounded-md border border-slate-300 bg-slate-50 text-base hover:bg-slate-100 cursor-pointer dark:bg-slate-800 dark:border-slate-600">
                      {c}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label={t('Haydovchi', 'Водитель', 'Driver')}>
                <label className="flex items-center gap-3 min-h-12 text-lg cursor-pointer">
                  <input type="checkbox" className="w-6 h-6" checked={form.isDriver} onChange={(e) => setForm({ ...form, isDriver: e.target.checked })} />
                  {t('Ha, haydovchi', 'Да, водитель', 'Yes, a driver')}
                </label>
              </Field>
              <Field label={t('Hamshira imzosi', 'Подпись медсестры', 'Nurse signature')}>
                <input className={inputCls} value={form.nurseSignature} onChange={(e) => setForm({ ...form, nurseSignature: e.target.value })} />
              </Field>
              <Field label={t('Xodim imzosi', 'Подпись сотрудника', 'Employee signature')}>
                <input className={inputCls} value={form.signature} onChange={(e) => setForm({ ...form, signature: e.target.value })} />
              </Field>
              <Field label={t('Izoh', 'Примечание', 'Notes')} wide>
                <textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
            </div>
            {formError && <p role="alert" className="rounded-lg border-2 border-red-300 bg-red-50 p-4 text-lg font-semibold text-red-800">{formError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.primary} onClick={save} disabled={saving}>
                {saving ? t('Saqlanmoqda…', 'Сохранение…', 'Saving…') : t('Saqlash', 'Сохранить', 'Save')}
              </button>
              <button type="button" className={btn.secondary} onClick={() => setForm(null)} disabled={saving}>
                {t('Bekor qilish', 'Отмена', 'Cancel')}
              </button>
            </div>
          </div>
        )}

        <section aria-live="polite" className="space-y-3">
          {loading && <p className="text-slate-600">{t('Yuklanmoqda…', 'Загрузка…', 'Loading…')}</p>}
          {loadError && (
            <div role="alert" className="rounded-lg border-2 border-red-300 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-red-800">{loadError}</span>
              <button type="button" className={btn.secondary} onClick={load}>{t('Qayta urinish', 'Повторить', 'Retry')}</button>
            </div>
          )}
          {!loading && !loadError && items.length === 0 && (
            <p className="rounded-lg border-2 border-dashed border-slate-300 p-6 text-center text-slate-600">{t("Bu ro'yxatda hech kim yo'q", 'Список пуст', 'Nobody in this list')}</p>
          )}
          {items.map((r) => {
            const last = day(r.lastExamDate)
            const el = last ? elapsedMonthsDays(last, today) : null
            return (
              <article key={r.id} className={`rounded-lg border-2 border-l-8 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 ${TONE[r.status]?.bar || ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold">{r.fullName}</h3>
                    <p className="text-slate-600 dark:text-slate-400">
                      {r.department} · {r.position}
                      {r.isDriver ? ` · ${t('haydovchi', 'водитель', 'driver')}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={r.status} text={label[r.status] || r.status} />
                </div>
                <dl className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2">
                  <div>
                    <dt className="text-base text-slate-600 dark:text-slate-400">{t("Oxirgi ko'rik", 'Последний осмотр', 'Last exam')}</dt>
                    <dd>{last ? human(last) : `— (${r.examDate})`}</dd>
                  </div>
                  <div>
                    <dt className="text-base text-slate-600 dark:text-slate-400">{t("O'tgan vaqt", 'Прошло', 'Elapsed')}</dt>
                    <dd>{el ? `${el.months} ${t('oy', 'мес', 'mo')} ${el.days} ${t('kun', 'дн', 'd')}` : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-base text-slate-600 dark:text-slate-400">{t("Keyingi ko'rik", 'Следующий осмотр', 'Next exam')}</dt>
                    <dd className="font-semibold">{r.nextExamDate ? human(day(r.nextExamDate)) : '—'}</dd>
                  </div>
                  {r.bloodPressure && (
                    <div>
                      <dt className="text-base text-slate-600 dark:text-slate-400">{t('Bosim', 'Давление', 'Pressure')}</dt>
                      <dd>{r.bloodPressure}</dd>
                    </div>
                  )}
                  {r.conclusion && (
                    <div className="sm:col-span-2">
                      <dt className="text-base text-slate-600 dark:text-slate-400">{t('Xulosa', 'Заключение', 'Conclusion')}</dt>
                      <dd>{r.conclusion}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className={btn.primary} onClick={() => openEdit(r, true)}>
                    {t("Bugun ko'rikdan o'tdi", 'Прошёл осмотр сегодня', 'Examined today')}
                  </button>
                  <button type="button" className={btn.secondary} onClick={() => openEdit(r)}>
                    {t('Tahrirlash', 'Изменить', 'Edit')}
                  </button>
                  <button type="button" className={btn.danger} onClick={() => remove(r)}>
                    {t("O'chirish", 'Удалить', 'Delete')}
                  </button>
                </div>
              </article>
            )
          })}
        </section>
      </div>

      <div className="hidden print:block text-black text-[10pt]">
        <h1 className="text-center text-[14pt] font-bold">Ходимларни даврий тиббий кўрикдан ўтказиш рўйхати</h1>
        <p className="text-center mb-3">{human(today)}</p>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {['№', 'Ф.И.Ш.', 'Бўлинма', 'Лавозим', 'Охирги кўрик', 'Кейинги кўрик', 'А/Б', 'Хулоса', 'Ҳолат'].map((h) => (
                <th key={h} className="border border-black p-1 text-left">{h}</th>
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

function Field({ label, required, wide, children }: { label: string; required?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <div className="text-base font-semibold mb-1.5">
        {label}
        {required && <span className="text-red-700"> *</span>}
      </div>
      {children}
    </div>
  )
}

function StatusBadge({ status, text }: { status: MedicalExamStatus; text: string }) {
  return <span className={`inline-block px-3 py-1 rounded-md border text-base font-semibold ${TONE[status]?.badge || ''}`}>{text}</span>
}
