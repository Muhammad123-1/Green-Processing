'use client'

/** «Control and SMS»: switching the chain on, its limits, who answers for what and the SMS mode. */
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowLeft, Bell, Loader2, MessageSquare, Power, Save, Scale, Send, ShieldCheck, Users } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { CHAINABLE_FIELDS, materialName, type Channel, type ChainSettings, type LadderStep, type RecipientKind, type TaskStep } from '@/lib/chainControl'
import { BTN, INPUT, NOTE_RED, api, sideName } from './chainClient'

interface Person { id: number; name: string; role: string }
interface View { settings: ChainSettings; withoutPhone: Person[]; staff: Person[]; provider: 'eskiz' | 'console'; today: string }

const STEPS: Record<TaskStep, [string, string]> = {
  ACCEPT: ['Sex yoki oshxona qabul qilmasa', 'Цех или кухня не принимает'],
  CONFIRM_ISSUE: ['Sklad hujjatsiz olinganini tasdiqlamasa', 'Склад не подтверждает взятое без документа'],
  EXPLAIN_ISSUER: ['Sklad farqqa izoh yozmasa', 'Склад не объясняет расхождение'],
  QC_REVIEW: ['Sifat nazorati xulosa yozmasa', 'Контроль качества не пишет заключение'],
  RESOLVE: ['Direktor farqni hal qilmasa', 'Директор не решает расхождение'],
}
const WHO: Record<RecipientKind, [string, string]> = {
  ASSIGNEE: ["Mas'ul xodim", 'Ответственный'],
  ROLE_LEAD: ["Bo'lim boshlig'i", 'Руководитель'],
  ISSUER: ['Bergan xodim', 'Выдавший'],
  DIRECTOR: ['Direktor', 'Директор'],
}

/** what is typed; turned into numbers only when saved, so «0.» can be typed */
const toNumber = (v: unknown) => {
  const n = Number(String(v).trim().replace(',', '.'))
  return String(v).trim() === '' || !Number.isFinite(n) ? null : n
}

function Num({ label, value, unit, onChange }: { label: string; value: string; unit?: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-xs font-semibold text-slate-500">
      {label}
      <span className="relative mt-1 block">
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className={`${INPUT} ${unit ? 'pr-12' : ''} font-bold`} />
        {unit && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{unit}</span>}
      </span>
    </label>
  )
}

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3 dark:border-dark-700">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600" />
      <span>
        <span className="block text-sm font-bold text-slate-900 dark:text-white">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  )
}

const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-bold ${on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 text-slate-600 dark:border-dark-700 dark:text-slate-300'}`
const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

/** the numbers of the form as text */
const texts = (s: ChainSettings) => ({
  share: String(Math.round(s.tolerance.share * 100_000) / 1000),
  minKg: String(s.tolerance.minAbsByUnit.kg ?? 0),
  cancel: String(s.cancelWindowMinutes),
  bigKg: String(s.instantDirectorSms.minKg),
  bigShare: String(Math.round(s.instantDirectorSms.minShare * 100_000) / 1000),
  perDay: String(s.maxSmsPerDay),
  ...Object.fromEntries(Object.entries(s.ladder).flatMap(([step, list]) => list.map((l, i) => [`${step}.${i}`, String(l.afterMin)]))),
}) as Record<string, string>

export default function ChainSettingsPanel() {
  const { formatDual, lang } = useLanguage()
  const [view, setView] = useState<View | null>(null)
  const [s, setS] = useState<ChainSettings | null>(null)
  const [num, setNum] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const show = (v: View) => {
    setView(v)
    setS(v.settings)
    setNum(texts(v.settings))
  }
  useEffect(() => {
    api<View>('/api/chain/settings').then(show).catch((e) => setError(e.message))
  }, [])

  if (!view || !s) return error ? <div className={NOTE_RED}>{error}</div> : <Loader2 className="mx-auto my-16 animate-spin text-slate-400" size={32} />
  const set = (patch: Partial<ChainSettings>) => setS({ ...s, ...patch })
  const n = (key: string) => ({ value: num[key] ?? '', onChange: (v: string) => setNum({ ...num, [key]: v }) })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const v = Object.fromEntries(Object.entries(num).map(([k, t]) => [k, toNumber(t)]))
    if (Object.values(v).some((x) => x == null || x < 0)) return setError(formatDual("Barcha sonlarni to'ldiring", 'Заполните все числа'))
    setBusy(true)
    setError('')
    try {
      const ladder = Object.fromEntries(Object.entries(s.ladder).map(([step, list]) => [step, list.map((l, i) => ({ ...l, afterMin: v[`${step}.${i}`]! }))]))
      const { acceptSlaMinutes: _sla, chainStartAt: _at, ...rest } = s
      show(
        await api<View>(
          '/api/chain/settings',
          {
            ...rest,
            cancelWindowMinutes: v.cancel,
            maxSmsPerDay: v.perDay,
            tolerance: { ...s.tolerance, share: v.share! / 100, minAbsByUnit: { ...s.tolerance.minAbsByUnit, kg: v.minKg } },
            instantDirectorSms: { minKg: v.bigKg, minShare: v.bigShare! / 100 },
            ladder,
          },
          { method: 'PUT' }
        )
      )
      toast.success(formatDual('Saqlandi', 'Сохранено'))
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const test = async () => {
    setTesting(true)
    try {
      const r = await api<{ status: string; error: string | null; phone: string }>('/api/chain/sms-test', {})
      if (r.status === 'FAILED') toast.error(`${r.phone}: ${r.error}`)
      else if (r.status === 'SKIPPED') toast.info(formatDual(`Sinov rejimi: ${r.phone} ga haqiqiy SMS yuborilmadi`, `Тестовый режим: настоящее SMS на ${r.phone} не отправлено`))
      else toast.success(formatDual(`${r.phone} ga SMS yuborildi`, `SMS отправлено на ${r.phone}`))
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setTesting(false)
    }
  }

  const people = (label: string, hint: string, value: number[], onChange: (v: number[]) => void) => (
    <div className="space-y-1.5">
      <div className="text-xs text-slate-500">
        <b className="text-slate-700 dark:text-slate-200">{label}</b> · {value.length ? `${value.length}` : hint}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((id) => (
          <button key={id} type="button" onClick={() => onChange(flip(value, id))} className={chip(true)} title={formatDual('Olib tashlash', 'Убрать')}>
            {view.staff.find((p) => p.id === id)?.name ?? `#${id}`} ×
          </button>
        ))}
        <select value="" onChange={(e) => e.target.value && onChange([...value, Number(e.target.value)])} aria-label={label} className={`${INPUT} !w-auto py-1 text-xs`}>
          <option value="">+ {formatDual("qo'shish", 'добавить')}</option>
          {view.staff
            .filter((p) => !value.includes(p.id))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.role})
              </option>
            ))}
        </select>
      </div>
    </div>
  )
  const roleName = (r: string) => (r === 'QUALITY_CONTROL' ? formatDual('Sifat nazorati', 'Контроль качества') : sideName(r, formatDual))

  return (
    <form onSubmit={save} className="mx-auto max-w-4xl space-y-5 pb-16">
      <Link href="/settings" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white">
        <ArrowLeft size={15} /> {formatDual('Sozlamalar', 'Настройки', 'Settings')}
      </Link>
      <PageHeader
        chip={formatDual('Sozlamalar', 'Настройки', 'Settings')}
        chipIcon={ShieldCheck}
        title={formatDual('Nazorat va SMS', 'Контроль и SMS', 'Control and SMS')}
        actions={
          <button type="submit" disabled={busy} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {formatDual('Saqlash', 'Сохранить', 'Save')}
          </button>
        }
      />
      {error && <div className={NOTE_RED}>{error}</div>}

      <SectionCard title={formatDual('Tasdiqlash zanjiri', 'Цепочка подтверждения')} icon={Power} tone="emerald">
        <div className="space-y-4">
          <Toggle
            on={s.enabled}
            onChange={(enabled) => set({ enabled })}
            label={formatDual('Zanjir yoqilgan', 'Цепочка включена')}
            hint={formatDual("Tanlangan sanadan boshlab bu mahsulotlarning chiqimi qo'lda yozilmaydi: sklad beradi, sex tortib qabul qiladi.", 'С выбранной даты расход этих материалов не пишется вручную: склад выдаёт, цех взвешивает и принимает.')}
          />
          <label className="block text-xs font-semibold text-slate-500">
            {formatDual('Qaysi kundan', 'С какого дня')}
            <input type="date" min={s.chainStartDate && s.chainStartDate < view.today ? s.chainStartDate : view.today} value={s.chainStartDate || ''} onChange={(e) => set({ chainStartDate: e.target.value || null })} className={`${INPUT} mt-1 block !w-auto`} />
          </label>
          <div>
            <div className="mb-1.5 text-xs font-semibold text-slate-500">{formatDual('Mahsulotlar', 'Материалы')}</div>
            <div className="flex flex-wrap gap-1.5">
              {CHAINABLE_FIELDS.map((f) => (
                <button key={f} type="button" aria-pressed={s.chainFields.includes(f)} onClick={() => set({ chainFields: flip(s.chainFields, f) })} className={chip(s.chainFields.includes(f))}>
                  {materialName(f, f, lang === 'ru')}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle on={s.blindReceiving} onChange={(blindReceiving) => set({ blindReceiving })} label={formatDual("Ko'r-ko'rona qabul", 'Слепая приёмка')} hint={formatDual("Qabul qiluvchi sklad yozgan miqdorni ko'rmaydi", 'Получатель не видит количество склада')} />
            <Toggle on={s.requirePin} onChange={(requirePin) => set({ requirePin })} label={formatDual('PIN bilan tasdiqlash', 'Подтверждение по PIN')} hint={formatDual("Umumiy planshet uchun. Avval har kim o'z sozlamasida PIN qo'yadi", 'Для общего планшета. Сначала каждый задаёт PIN в своих настройках')} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title={formatDual('Farq chegarasi', 'Допуск расхождения')} icon={Scale} tone="amber">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Num label={formatDual('Ruxsat etilgan farq', 'Допустимая разница')} unit="%" {...n('share')} />
          <Num label={formatDual('Lekin kamida', 'Но не меньше')} unit="kg" {...n('minKg')} />
          <Num label={formatDual('Bekor qilish vaqti', 'Время на отмену')} unit={formatDual('daq', 'мин')} {...n('cancel')} />
          <Num label={formatDual('Direktorga darhol', 'Сразу директору')} unit="kg" {...n('bigKg')} />
          <Num label={formatDual('yoki', 'или')} unit="%" {...n('bigShare')} />
        </div>
      </SectionCard>

      <SectionCard title={formatDual("Mas'ullar", 'Ответственные')} icon={Users} tone="blue">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.keys(s.responsible).map((r) => (
              <React.Fragment key={r}>
                {people(`${roleName(r)}: ${formatDual("mas'ul", 'ответственный')}`, formatDual("tanlanmagan: bo'limning hammasi", 'не выбран: весь отдел'), s.responsible[r], (v) => set({ responsible: { ...s.responsible, [r]: v } }))}
              </React.Fragment>
            ))}
            {Object.keys(s.leads).map((r) => (
              <React.Fragment key={r}>
                {people(`${roleName(r)}: ${formatDual("boshliq", 'руководитель')}`, formatDual('tanlanmagan', 'не выбран'), s.leads[r], (v) => set({ leads: { ...s.leads, [r]: v } }))}
              </React.Fragment>
            ))}
            {people(formatDual('Direktorlar', 'Директора'), formatDual('tanlanmagan: barcha direktorlar', 'не выбраны: все директора'), s.directorUserIds, (directorUserIds) => set({ directorUserIds }))}
          </div>
          {view.withoutPhone.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <b>{formatDual("Telefoni yo'q, SMS bormaydi:", 'Без телефона, SMS не придёт:')}</b> {view.withoutPhone.map((p) => p.name).join(', ')}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title={formatDual('Kechiksa kimga xabar boradi', 'Кому сообщать при опоздании')} icon={Bell} tone="red">
        <div className="space-y-4">
          {(Object.keys(STEPS) as TaskStep[]).map((step) => (
            <div key={step} className="space-y-2">
              <div className="text-sm font-bold text-slate-900 dark:text-white">{formatDual(...STEPS[step])}</div>
              {s.ladder[step].map((l, i) => {
                const change = (patch: Partial<LadderStep>) => set({ ladder: { ...s.ladder, [step]: s.ladder[step].map((x, j) => (j === i ? { ...x, ...patch } : x)) } })
                return (
                  <div key={i} className="flex flex-wrap items-center gap-1.5">
                    <input inputMode="numeric" aria-label={formatDual('Necha daqiqadan keyin', 'Через сколько минут')} {...n(`${step}.${i}`)} onChange={(e) => setNum({ ...num, [`${step}.${i}`]: e.target.value })} className={`${INPUT} !w-20 py-1.5 text-center font-bold`} />
                    <span className="mr-2 text-xs text-slate-500">{formatDual('daqiqadan keyin', 'мин спустя')}</span>
                    {(Object.keys(WHO) as RecipientKind[]).map((w) => (
                      <button key={w} type="button" aria-pressed={l.to.includes(w)} onClick={() => change({ to: flip(l.to, w) })} className={chip(l.to.includes(w))}>
                        {formatDual(...WHO[w])}
                      </button>
                    ))}
                    <span className="mx-1 text-slate-300">|</span>
                    {(['SMS', 'TELEGRAM'] as Channel[]).map((c) => (
                      <button key={c} type="button" aria-pressed={l.channels.includes(c)} onClick={() => change({ channels: flip(l.channels, c) })} className={chip(l.channels.includes(c))}>
                        {c === 'SMS' ? 'SMS' : 'Telegram'}
                      </button>
                    ))}
                  </div>
                )
              })}
            </div>
          ))}
          <div className="flex flex-wrap items-end gap-3">
            {(['from', 'to'] as const).map((k) => (
              <label key={k} className="block text-xs font-semibold text-slate-500">
                {k === 'from' ? formatDual('Tungi sokinlik: dan', 'Тихие часы: с') : formatDual('gacha', 'до')}
                <input type="time" value={s.quietHours[k]} onChange={(e) => set({ quietHours: { ...s.quietHours, [k]: e.target.value } })} className={`${INPUT} mt-1 block !w-auto`} />
              </label>
            ))}
            <p className="max-w-sm text-xs text-slate-500">{formatDual("Bu vaqtda faqat mas'ul xodimga birinchi eslatma boradi, qolganlari ertalab yuboriladi.", 'В это время приходит только первое напоминание ответственному, остальные — утром.')}</p>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="SMS" icon={MessageSquare} tone="indigo">
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['DRY_RUN', formatDual('Sinov', 'Тестовый'), formatDual('Xabarlar faqat jurnalga yoziladi, hech kimga bormaydi', 'Сообщения только пишутся в журнал, никому не уходят')],
                ['LIVE', formatDual('Haqiqiy', 'Рабочий'), formatDual('SMS va Telegram xodimlarga yuboriladi', 'SMS и Telegram уходят сотрудникам')],
              ] as const
            ).map(([mode, label, hint]) => (
              <button key={mode} type="button" aria-pressed={s.smsMode === mode} onClick={() => set({ smsMode: mode })} className={`rounded-2xl border-2 p-3 text-left ${s.smsMode === mode ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-dark-700'}`}>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{label}</div>
                <div className="text-xs text-slate-500">{hint}</div>
              </button>
            ))}
          </div>
          {view.provider !== 'eskiz' && s.smsMode === 'LIVE' && (
            <p className="text-sm text-amber-700 dark:text-amber-300">{formatDual("SMS xizmati (Eskiz) serverda hali ulanmagan: SMS baribir yuborilmaydi.", 'SMS-сервис (Eskiz) на сервере ещё не подключён: SMS всё равно не уйдут.')}</p>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <Num label={formatDual('Kuniga eng ko‘p SMS', 'Максимум SMS в день')} {...n('perDay')} />
            <button type="button" onClick={test} disabled={testing} className={`${BTN} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-200 dark:hover:bg-dark-800`}>
              {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {formatDual("O'zimga test SMS", 'Тестовое SMS себе')}
            </button>
          </div>
        </div>
      </SectionCard>
    </form>
  )
}
