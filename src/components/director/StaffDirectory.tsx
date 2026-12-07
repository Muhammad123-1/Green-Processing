'use client'

/**
 * Staff directory page (/director/staff) with phone, salary, pay day and hire date / tenure.
 * Only HR and the director receive this data (/api/hr answers 403 to everyone else, including the
 * administrator); when the API refuses, the card is not rendered at all.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Briefcase, Phone, Search, Users } from 'lucide-react'
import { tenureBetween } from '@/lib/staffAccess'
import { ScrollSentinel, useVisibleCount } from '@/components/common/InfiniteScroll'
import { useLanguage } from '@/components/providers/LanguageProvider'

interface StaffRow {
  id: number
  firstName: string
  lastName: string
  position: string
  department?: string
  phone?: string | null
  baseSalary: number
  payDay?: number | null
  hireDate: string
  isActive?: boolean
  status?: string
}

// Job titles are typed in Uzbek in HR; the common ones are shown in the chosen language.
const POSITIONS: Record<string, [string, string]> = {
  "bosh direktor": ["Генеральный директор", "General Director"],
  "direktor": ["Директор", "Director"],
  "bosh buxgalter": ["Главный бухгалтер", "Chief Accountant"],
  "buxgalter": ["Бухгалтер", "Accountant"],
  "bosh texnolog": ["Главный технолог", "Chief Technologist"],
  "texnolog": ["Технолог", "Technologist"],
  "bosh sifat nazoratchisi": ["Главный контролёр качества", "Head of Quality Control"],
  "sifat nazoratchisi": ["Контролёр качества", "Quality Inspector"],
  "sex boshlig'i": ["Начальник цеха", "Shop Manager"],
  "ta'minot boshlig'i": ["Начальник снабжения", "Head of Supply"],
  "katta omborchi": ["Старший кладовщик", "Senior Storekeeper"],
  "omborchi": ["Кладовщик", "Storekeeper"],
  "logistika menejeri": ["Менеджер по логистике", "Logistics Manager"],
  "kadrlar menejeri": ["Менеджер по персоналу", "HR Manager"],
  "bosh oshpaz": ["Шеф-повар", "Head Chef"],
  "oshpaz": ["Повар", "Cook"],
  "degustatsiya mutaxassisi": ["Специалист по дегустации", "Tasting Specialist"],
  "qo'riqlash xizmati": ["Служба охраны", "Security"],
  "tizim administratori": ["Системный администратор", "System Administrator"],
}
const positionKey = (p: string) => p.trim().toLowerCase().replace(/[‘’ʻʼ`]/g, "'").replace(/\s+/g, " ")

const todayTashkent = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())
const dmy = (v: string) => String(v || '').slice(0, 10).split('-').reverse().join('.')

export default function StaffDirectory({ lang: propLang }: { lang?: string }) {
  const { directorLang, lang: ctxLang } = useLanguage()
  const lang = propLang || directorLang || ctxLang || 'uz'
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const position = (p: string | null | undefined) => {
    const hit = p ? POSITIONS[positionKey(p)] : undefined
    return hit ? t(p as string, hit[0], hit[1]) : p || '—'
  }
  const [rows, setRows] = useState<StaffRow[] | null>(null)
  const [allowed, setAllowed] = useState(true)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch('/api/hr', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          if (!cancelled) setAllowed(false)
          return
        }
        if (res.ok && !cancelled) setRows(await res.json())
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const today = todayTashkent()
  const active = useMemo(() => (rows || []).filter((r) => r.isActive !== false && r.status !== 'TERMINATED'), [rows])
  const payroll = useMemo(() => active.reduce((n, r) => n + (Number(r.baseSalary) || 0), 0), [active])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows || []).filter((r) => !q || `${r.firstName} ${r.lastName} ${r.position} ${r.phone || ''} ${r.department || ''}`.toLowerCase().includes(q))
  }, [rows, query])

  const scroll = useVisibleCount(query, filtered.length)

  if (!allowed) return <div className="p-8 text-center text-slate-500">{t('Bu bo‘lim faqat Direktor va HR uchun', 'Раздел только для директора и HR', 'Director and HR only')}</div>

  const tenure = (hire: string) => {
    const x = tenureBetween(String(hire).slice(0, 10), today)
    if (!x) return '—'
    const parts = [x.years > 0 ? `${x.years} ${t('yil', 'г.', 'y')}` : '', `${x.months} ${t('oy', 'мес.', 'mo')}`]
    return parts.filter(Boolean).join(' ')
  }

  return (
    <div className="flex flex-col bg-white dark:bg-dark-900 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between gap-3 p-5 border-b border-slate-100 dark:border-dark-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <Users size={20} />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white">{t('Xodimlar ro‘yxati', 'Список сотрудников', 'Staff directory')}</h3>
                    <p className="text-xs text-slate-500">
                      {t('Faqat Direktor va HR ko‘radi', 'Видят только директор и HR', 'Visible to the director and HR only')} · {active.length} {t('faol', 'активных', 'active')} ·{' '}
                      {t('oylik fondi', 'фонд оплаты', 'payroll')}: {payroll.toLocaleString('uz-UZ')} UZS
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-4 border-b border-slate-100 dark:border-dark-800">
                <div className="relative max-w-sm">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('Ism, lavozim, telefon…', 'Имя, должность, телефон…', 'Name, position, phone…')}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-dark-700 bg-slate-50 dark:bg-dark-800 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-dark-850 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="p-3 text-left">{t('Ism familiya', 'Имя фамилия', 'Name')}</th>
                      <th className="p-3 text-left">{t('Lavozim', 'Должность', 'Position')}</th>
                      <th className="p-3 text-left">{t('Telefon', 'Телефон', 'Phone')}</th>
                      <th className="p-3 text-right">{t('Oylik (UZS)', 'Оклад (UZS)', 'Salary (UZS)')}</th>
                      <th className="p-3 text-center">{t('Oylik kuni', 'День выплаты', 'Pay day')}</th>
                      <th className="p-3 text-center">{t('Ishga kirgan sana', 'Дата приёма', 'Hired')}</th>
                      <th className="p-3 text-center">{t('Ish staji', 'Стаж', 'Tenure')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, scroll.visible).map((r) => (
                      <tr key={r.id} className="border-t border-slate-100 dark:border-dark-800 hover:bg-slate-50/70 dark:hover:bg-dark-850">
                        <td className="p-3 font-semibold text-slate-900 dark:text-white">{r.firstName} {r.lastName}</td>
                        <td className="p-3 text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5"><Briefcase size={13} className="text-slate-400" />{position(r.position)}</span>
                        </td>
                        <td className="p-3 font-mono text-slate-700 dark:text-slate-300">
                          {r.phone ? <span className="inline-flex items-center gap-1.5"><Phone size={13} className="text-slate-400" />{r.phone}</span> : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{Number(r.baseSalary || 0).toLocaleString('uz-UZ')}</td>
                        <td className="p-3 text-center">{r.payDay ? t(`${r.payDay}-sana`, `${r.payDay}-е число`, `day ${r.payDay}`) : <span className="text-slate-400">—</span>}</td>
                        <td className="p-3 text-center font-mono">{dmy(r.hireDate)}</td>
                        <td className="p-3 text-center text-slate-600 dark:text-slate-300">{tenure(r.hireDate)}</td>
                      </tr>
                    ))}
                    {rows && !filtered.length && (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">{t('Xodim topilmadi', 'Сотрудники не найдены', 'No staff found')}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                <ScrollSentinel hasMore={scroll.hasMore} onMore={scroll.more} />
              </div>
    </div>
  )
}
