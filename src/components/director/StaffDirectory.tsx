'use client'

/**
 * Director panel: staff directory with phone, salary, pay day and hire date / tenure.
 * Only HR and the director receive this data (/api/hr answers 403 to everyone else, including the
 * administrator); when the API refuses, the card is not rendered at all.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Briefcase, Phone, Search, UserRound, Users, X } from 'lucide-react'
import { tenureBetween } from '@/lib/staffAccess'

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

const todayTashkent = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())
const dmy = (v: string) => String(v || '').slice(0, 10).split('-').reverse().join('.')

export default function StaffDirectory({ lang = 'uz' }: { lang?: string }) {
  const t = (uz: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : uz)
  const [rows, setRows] = useState<StaffRow[] | null>(null)
  const [allowed, setAllowed] = useState(true)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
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

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const today = todayTashkent()
  const active = useMemo(() => (rows || []).filter((r) => r.isActive !== false && r.status !== 'TERMINATED'), [rows])
  const payroll = useMemo(() => active.reduce((n, r) => n + (Number(r.baseSalary) || 0), 0), [active])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows || []).filter((r) => !q || `${r.firstName} ${r.lastName} ${r.position} ${r.phone || ''} ${r.department || ''}`.toLowerCase().includes(q))
  }, [rows, query])

  if (!allowed) return null

  const tenure = (hire: string) => {
    const x = tenureBetween(String(hire).slice(0, 10), today)
    if (!x) return '—'
    const parts = [x.years > 0 ? `${x.years} ${t('yil', 'г.', 'y')}` : '', `${x.months} ${t('oy', 'мес.', 'mo')}`]
    return parts.filter(Boolean).join(' ')
  }

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        className="group relative overflow-hidden bg-white dark:bg-dark-900 p-5 rounded-3xl border border-slate-200 dark:border-dark-750 hover:border-emerald-500 shadow-sm hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
            <UserRound size={24} />
          </div>
          <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 group-hover:translate-x-1 transition-transform">
            {t("Ko'rish", 'Открыть', 'Open')} &rarr;
          </span>
        </div>
        <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1">{t('Xodimlar ro‘yxati', 'Список сотрудников', 'Staff directory')}</h4>
        <p className="text-xs text-slate-500 mt-1">
          {rows ? `${active.length} ${t('ta xodim', 'сотр.', 'staff')} · ${payroll.toLocaleString('uz-UZ')} UZS` : t('Yuklanmoqda…', 'Загрузка…', 'Loading…')}
        </p>
      </div>

      {mounted &&
        open &&
        createPortal(
          <div onClick={() => setOpen(false)} className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-6xl max-h-[90vh] flex flex-col bg-white dark:bg-dark-900 rounded-3xl border border-slate-200 dark:border-dark-750 shadow-2xl overflow-hidden">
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
                <button onClick={() => setOpen(false)} aria-label="close" className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-dark-800 cursor-pointer">
                  <X size={18} />
                </button>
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
                    {filtered.map((r) => (
                      <tr key={r.id} className="border-t border-slate-100 dark:border-dark-800 hover:bg-slate-50/70 dark:hover:bg-dark-850">
                        <td className="p-3 font-semibold text-slate-900 dark:text-white">{r.firstName} {r.lastName}</td>
                        <td className="p-3 text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5"><Briefcase size={13} className="text-slate-400" />{r.position}</span>
                        </td>
                        <td className="p-3 font-mono text-slate-700 dark:text-slate-300">
                          {r.phone ? <span className="inline-flex items-center gap-1.5"><Phone size={13} className="text-slate-400" />{r.phone}</span> : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{Number(r.baseSalary || 0).toLocaleString('uz-UZ')}</td>
                        <td className="p-3 text-center">{r.payDay ? `${r.payDay}-${t('sana', 'число', 'th')}` : <span className="text-slate-400">—</span>}</td>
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
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
