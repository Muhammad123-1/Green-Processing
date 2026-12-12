'use client'

/** «Control and notices»: switching the chain on, its limits, who answers for what and who is told of a delay. */
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowLeft, Bell, Loader2, Power, Save, Scale, ShieldCheck, Users } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { CHAINABLE_FIELDS, materialName, type ChainSettings, type LadderStep, type RecipientKind, type TaskStep } from '@/lib/chainControl'
import { BTN, INPUT, NOTE_RED, WHO, api, sideName } from './chainClient'

interface Person { id: number; name: string; role: string }
interface View { settings: ChainSettings; staff: Person[]; today: string }

const STEPS: Record<TaskStep, [string, string]> = {
  ACCEPT: ['Sex yoki oshxona qabul qilmasa', 'Цех или кухня не принимает'],
  CONFIRM_ISSUE: ['Sklad hujjatsiz olinganini tasdiqlamasa', 'Склад не подтверждает взятое без документа'],
  EXPLAIN_ISSUER: ['Sklad farqqa izoh yozmasa', 'Склад не объясняет расхождение'],
  QC_REVIEW: ['Sifat nazorati xulosa yozmasa', 'Контроль качества не пишет заключение'],
  RESOLVE: ['Direktor farqni hal qilmasa', 'Директор не решает расхождение'],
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
  bigKg: String(s.instantDirector.minKg),
  bigShare: String(Math.round(s.instantDirector.minShare * 100_000) / 1000),
  ...Object.fromEntries(Object.entries(s.ladder).flatMap(([step, list]) => list.map((l, i) => [`${step}.${i}`, String(l.afterMin)]))),
}) as Record<string, string>

export default function ChainSettingsPanel() {
  const { formatDual, lang } = useLanguage()
  const [view, setView] = useState<View | null>(null)
  const [s, setS] = useState<ChainSettings | null>(null)
  const [num, setNum] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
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
            tolerance: { ...s.tolerance, share: v.share! / 100, minAbsByUnit: { ...s.tolerance.minAbsByUnit, kg: v.minKg } },
            instantDirector: { minKg: v.bigKg, minShare: v.bigShare! / 100 },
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
        title={formatDual('Nazorat va xabarlar', 'Контроль и уведомления', 'Control and notices')}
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
        </div>
      </SectionCard>

      <SectionCard title={formatDual('Kechiksa kimga xabar boradi', 'Кому сообщать при опоздании')} icon={Bell} tone="red">
        <div className="space-y-4">
          <p className="text-xs text-slate-500">{formatDual("Xabar tizimning o'zida, qo'ng'iroqchada va ekranda chiqadi. Mas'ul xodim uni darhol ko'radi va ishni bajarguncha har 15 daqiqada eslatiladi. Kechiksa, quyidagilar ham xabar oladi.", 'Уведомления приходят в самой системе: в колокольчике и на экране. Ответственный видит его сразу, с напоминанием каждые 15 минут, пока не выполнит. При опоздании сообщение получают и эти люди.')}</p>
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
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </SectionCard>

    </form>
  )
}
