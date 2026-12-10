'use client'

/**
 * Kunlik checklist (smena yakuni):
 *   1. Sana + smena tanlanadi -> shu kunning jurnallari (dezinfeksiya, qadoqlash, kalibrovka, harorat) va
 *      kunlik reja yuklanadi; o'lchovlar jurnaldan to'ladi, holat me'yor bo'yicha taklif qilinadi.
 *   2. Nazoratchi har bir nuqtani tasdiqlaydi (OK / Nuqson); nuqsonda ko'rilgan chora majburiy.
 *   3. Shu smena uchun checklist bor bo'lsa — o'sha ochiladi va tahrirlanadi (ikkinchi nusxa yaratilmaydi).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, CalendarDays, Check, ClipboardCheck, Database, Download, FileSpreadsheet, Loader2, Package, Printer, RotateCcw, Save, X } from 'lucide-react'
import { Badge, EmptyState, PillTabs, SectionCard, TD, TH, THEAD, TR } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import {
  CONTROL_POINTS,
  PACK_SPECS,
  effectiveStatus,
  emptyJournals,
  journalRowsFor,
  packSuggestion,
  prefillFromJournals,
  readingInNorm,
  saveProblems,
  suggestStatus,
  summarize,
  type ControlPoint,
  type DayJournals,
  type Lang,
  type PackSpec,
  type Status,
} from '@/lib/dailyChecklist'

interface PlanLine {
  product: string
  group: string | null
  unit: string
  plannedQty: number
  actualQty: number | null
  brakQty: number | null
}
interface DayData {
  user: { id: number; name: string; role: string }
  existing: any | null
  journals: DayJournals
  plan: { status: string; lines: PlanLine[] } | null
  lines: string[]
  batches: string[]
}

const todayTashkent = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const nowTime = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
const dmy = (v: string) => v.split('-').reverse().join('.')
const kg = (n: number | null | undefined) => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('ru-RU')} kg`)

const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-dark-700 dark:bg-dark-800 dark:text-white'
const label = 'mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400'

const TXT = {
  uz: {
    title: 'Kunlik checklist',
    tabForm: 'Checklist', tabArchive: 'Arxiv',
    shift: 'smena', line: 'Liniya', batch: 'Partiya', brak: 'Brak, kg', boxes: 'Tayyor, quti',
    points: 'Nazorat nuqtalari', packing: 'Qadoqlash', signoff: 'Imzolar',
    inspector: 'Nazoratchi', supervisor: "Smena boshlig'i", qa: 'Sifat muhandisi',
    ok: 'OK', fail: 'Nuqson', auto: 'avto', unchecked: 'belgilanmagan',
    disc: 'Nuqson tavsifi', act: "Ko'rilgan chora *", journal: 'Jurnal',
    save: 'Saqlash', update: 'Yangilash', saved: 'Saqlandi', print: 'Chop etish', excel: 'Excel', reset: 'Tozalash',
    editing: 'Saqlangan checklist ochildi', newOne: 'Yangi checklist',
    plan: 'Reja', made: 'chiqdi', noPlan: "Bu kunga reja yo'q — barcha mahsulotlar ko'rsatildi",
    measured: "o'lchov", worst: 'chetga eng ko\'p',
    noJournals: "Bu kunga jurnallarda yozuv yo'q — o'lchovlarni qo'lda kiriting",
    fromJournals: "Jurnallardan to'ldirildi",
    fromPlan: 'rejadan',
    jDis: 'dezinfeksiya', jPack: 'qadoqlash', jCal: 'kalibrovka', jTemp: 'harorat', jRaw: 'xomashyo',
    blockedUnchecked: (n: number[]) => `Belgilanmagan: ${n.join(', ')}`,
    blockedAction: (n: number[]) => `Ko'rilgan chora yozilmagan: ${n.join(', ')}`,
    archiveEmpty: "Hali saqlangan checklist yo'q",
    colDate: 'Sana', colResult: 'Natija', colInspector: 'Nazoratchi', open: 'Ochish',
    confirmReset: "Kiritilgan ma'lumotlar tozalansinmi?",
  },
  ru: {
    title: 'Ежедневный чек-лист',
    tabForm: 'Чек-лист', tabArchive: 'Архив',
    shift: 'смена', line: 'Линия', batch: 'Партия', brak: 'Брак, кг', boxes: 'Готово, кор.',
    points: 'Точки контроля', packing: 'Упаковка', signoff: 'Подписи',
    inspector: 'Контролёр', supervisor: 'Мастер смены', qa: 'Инженер по качеству',
    ok: 'OK', fail: 'Отклонение', auto: 'авто', unchecked: 'не отмечено',
    disc: 'Описание отклонения', act: 'Принятые меры *', journal: 'Журнал',
    save: 'Сохранить', update: 'Обновить', saved: 'Сохранено', print: 'Печать', excel: 'Excel', reset: 'Очистить',
    editing: 'Открыт сохранённый чек-лист', newOne: 'Новый чек-лист',
    plan: 'План', made: 'выпущено', noPlan: 'На этот день плана нет — показаны все продукты',
    measured: 'замеров', worst: 'макс. отклонение',
    noJournals: 'В журналах за этот день записей нет — введите замеры вручную',
    fromJournals: 'Заполнено из журналов',
    fromPlan: 'из плана',
    jDis: 'дезраствор', jPack: 'упаковка', jCal: 'калибровка', jTemp: 'температура', jRaw: 'сырьё',
    blockedUnchecked: (n: number[]) => `Не отмечено: ${n.join(', ')}`,
    blockedAction: (n: number[]) => `Не указаны меры: ${n.join(', ')}`,
    archiveEmpty: 'Сохранённых чек-листов пока нет',
    colDate: 'Дата', colResult: 'Результат', colInspector: 'Контролёр', open: 'Открыть',
    confirmReset: 'Очистить введённые данные?',
  },
}

/** OK / Nuqson; pressing the active one again clears it back to the suggestion. */
function StatusToggle({ own, suggested, onChange, t }: { own: Status; suggested: Status; onChange: (s: Status) => void; t: (typeof TXT)['uz'] }) {
  const shown = own ?? suggested
  const isAuto = own == null && suggested != null
  const btn = (val: boolean) => {
    const on = shown === val
    const tone = val
      ? on
        ? isAuto
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
          : 'border-emerald-600 bg-emerald-600 text-white'
        : 'border-slate-200 text-slate-500 hover:border-emerald-300 hover:text-emerald-700 dark:border-dark-700'
      : on
        ? isAuto
          ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
          : 'border-red-600 bg-red-600 text-white'
        : 'border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-700 dark:border-dark-700'
    return (
      <button type="button" onClick={() => onChange(own === val ? null : val)} className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${tone}`}>
        {val ? <Check size={13} /> : <X size={13} />}
        {val ? t.ok : t.fail}
      </button>
    )
  }
  return (
    <div className="flex items-center gap-1.5">
      {isAuto && <span className="text-[10px] font-semibold uppercase text-slate-400">{t.auto}</span>}
      {btn(true)}
      {btn(false)}
    </div>
  )
}

function JournalChips({ rows, t }: { rows: { label: string; ok: boolean }[]; t: (typeof TXT)['uz'] }) {
  if (!rows.length) return null
  const shown = rows.slice(0, 8)
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-[10px] font-semibold uppercase text-slate-400">{t.journal}:</span>
      {shown.map((r, i) => (
        <span
          key={i}
          className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${r.ok ? 'bg-slate-100 text-slate-600 dark:bg-dark-800 dark:text-slate-300' : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'}`}
        >
          {r.label}
        </span>
      ))}
      {rows.length > shown.length && <span className="text-[11px] text-slate-400">+{rows.length - shown.length}</span>}
    </div>
  )
}

function PointRow({ p, form, journals, set, L, t, highlight }: {
  p: ControlPoint
  form: Record<string, any>
  journals: DayJournals
  set: (patch: Record<string, any>) => void
  L: Lang
  t: (typeof TXT)['uz']
  highlight: boolean
}) {
  const own: Status = form[p.okKey] === true || form[p.okKey] === false ? form[p.okKey] : null
  const suggested = suggestStatus(p, form, journals)
  const status = own ?? suggested
  const ccp = p.kind !== 'OPRP'
  return (
    <div
      id={`cp-${p.n}`}
      className={`border-t border-slate-100 px-4 py-3.5 first:border-t-0 dark:border-dark-800 sm:px-5 ${status === false ? 'bg-red-50/50 dark:bg-red-950/10' : ''} ${highlight ? 'ring-2 ring-inset ring-amber-400' : ''}`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 gap-3">
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
              status === true ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : status === false ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'bg-slate-100 text-slate-500 dark:bg-dark-800'
            }`}
          >
            {p.n}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">{p.title[L]}</span>
                {ccp && <Badge tone="red">{p.kind}</Badge>}
              </div>
              <div className="text-xs text-slate-500">
                {p.norm[L]} · {p.freq[L]}
              </div>
            </div>

            {(p.readings || p.checks) && (
              <div className="flex flex-wrap gap-1.5">
                {p.readings?.map((r) => {
                  const inNorm = readingInNorm(r, form[r.key])
                  const wide = !r.min && !r.max && !r.label
                  return (
                    <label
                      key={r.key}
                      className={`flex items-center gap-1 rounded-lg border bg-white px-2 py-1 dark:bg-dark-800 ${
                        inNorm === false ? 'border-red-400 dark:border-red-700' : 'border-slate-200 focus-within:border-emerald-500 dark:border-dark-700'
                      }`}
                    >
                      {r.label && r.label !== '+' && <span className="font-mono text-[10px] text-slate-400">{r.label}</span>}
                      <input
                        value={form[r.key] ?? ''}
                        onChange={(e) => set({ [r.key]: e.target.value })}
                        inputMode={wide ? 'text' : 'decimal'}
                        className={`${wide ? 'w-56 text-left' : 'w-12 text-center'} bg-transparent text-sm font-semibold outline-none ${inNorm === false ? 'text-red-600' : 'text-slate-900 dark:text-white'}`}
                      />
                      <span className="text-[10px] text-slate-400">{r.unit}</span>
                    </label>
                  )
                })}
                {p.checks?.map((c) => {
                  const on = form[c.key] === true
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => set({ [c.key]: !on })}
                      className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        on ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'border-slate-200 text-slate-500 dark:border-dark-700'
                      }`}
                    >
                      {on && <Check size={12} />}
                      {c.label[L]}
                    </button>
                  )
                })}
              </div>
            )}

            <JournalChips rows={journalRowsFor(p, journals)} t={t} />

            {status === false && (
              <div className="grid gap-2 sm:grid-cols-2">
                <input value={form[p.discKey] ?? ''} onChange={(e) => set({ [p.discKey]: e.target.value })} placeholder={t.disc} className={input} />
                <input
                  value={form[p.actKey] ?? ''}
                  onChange={(e) => set({ [p.actKey]: e.target.value })}
                  placeholder={t.act}
                  className={`${input} ${!String(form[p.actKey] ?? '').trim() ? 'border-amber-400' : ''}`}
                />
              </div>
            )}
          </div>
        </div>
        <div className="pl-9 lg:pl-0">
          <StatusToggle own={own} suggested={suggested} onChange={(s) => set({ [p.okKey]: s })} t={t} />
        </div>
      </div>
    </div>
  )
}

export default function DailyChecklistContent() {
  const { lang } = useLanguage()
  const L: Lang = String(lang).startsWith('ru') ? 'ru' : 'uz'
  const t = TXT[L]

  const [view, setView] = useState<'form' | 'archive'>('form')
  const [date, setDate] = useState(todayTashkent)
  const [shift, setShift] = useState<'1' | '2'>('1')
  const [day, setDay] = useState<DayData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<Record<string, any>>({})
  const [meta, setMeta] = useState({ lineName: '', batchNumber: '', rejectedKg: '', totalOutputBox: '' })
  const [brakFromPlan, setBrakFromPlan] = useState(false)
  const [pack, setPack] = useState<Record<string, Status>>({})
  const [history, setHistory] = useState<any[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [highlight, setHighlight] = useState<number[]>([])

  const journals = day?.journals ?? emptyJournals()
  const set = useCallback((patch: Record<string, any>) => setForm((f) => ({ ...f, ...patch })), [])

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true)
    try {
      const res = await fetch('/api/daily-checklist', { cache: 'no-store' })
      if (res.ok) setHistory(await res.json())
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  // a slower answer for a date/shift the user already left must not overwrite the current one
  const requestNo = useRef(0)
  const loadDay = useCallback(async (d: string, s: '1' | '2') => {
    const my = ++requestNo.current
    setLoading(true)
    setHighlight([])
    try {
      const res = await fetch(`/api/daily-checklist/day?date=${d}&shift=${s}`, { cache: 'no-store' })
      const data: DayData = await res.json()
      if (my !== requestNo.current) return
      if (!res.ok) throw new Error((data as any).error || 'Xatolik')
      setDay(data)
      const ex = data.existing
      if (ex) {
        let f: Record<string, any> = {}
        try {
          f = JSON.parse(ex.formData || '{}')
        } catch {
          f = {}
        }
        setForm(f)
        setMeta({
          lineName: ex.lineName || '',
          batchNumber: ex.batchNumber || '',
          rejectedKg: ex.rejectedKg != null ? String(ex.rejectedKg) : '',
          totalOutputBox: ex.totalOutputBox != null ? String(ex.totalOutputBox) : '',
        })
        const items: any[] = Array.isArray(f.packagingItems) ? f.packagingItems : []
        const legacy: Record<string, unknown> = { lemon: f.packLemon, cucumber: f.packCucumber, tomato: f.packTomato, iceberg: f.packIceberg, onion: f.packOnion, coleslaw: f.packColeslaw }
        const p: Record<string, Status> = {}
        for (const spec of PACK_SPECS) {
          const v = items.length ? items.find((i) => i?.id === spec.id)?.statusOk : legacy[spec.id]
          p[spec.id] = v === true || v === false ? v : null
        }
        setPack(p)
        setBrakFromPlan(false)
        setEditingId(ex.id)
      } else {
        const blank: Record<string, any> = { inspectorName: data.user?.name || '' }
        setForm({ ...blank, ...prefillFromJournals(data.journals, blank) })
        const withBrak = (data.plan?.lines || []).filter((l) => l.brakQty != null)
        const brak = withBrak.reduce((n, l) => n + (l.brakQty || 0), 0)
        setMeta({ lineName: '', batchNumber: '', rejectedKg: withBrak.length ? String(Math.round(brak * 10) / 10) : '', totalOutputBox: '' })
        setBrakFromPlan(withBrak.length > 0)
        setPack({})
        setEditingId(null)
      }
    } catch (e: any) {
      if (my === requestNo.current) toast.error(e?.message || 'Yuklashda xatolik')
    } finally {
      if (my === requestNo.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDay(date, shift)
  }, [date, shift, loadDay])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  // Products to check: those in the day's plan; every product when there is no plan
  const planLines = day?.plan?.lines || []
  const specs: PackSpec[] = useMemo(() => {
    const groups = new Set(planLines.map((l) => l.group).filter(Boolean) as string[])
    const inPlan = PACK_SPECS.filter((s) => groups.has(s.group))
    return inPlan.length ? inPlan : PACK_SPECS
  }, [planLines])

  const statuses = CONTROL_POINTS.map((p) => effectiveStatus(p, form, journals))
  const okCount = statuses.filter((s) => s === true).length
  const failCount = statuses.filter((s) => s === false).length
  const journalCount = journals.disinfection.length + journals.fssc.length + journals.calibration.length + journals.process.length + journals.rawTemp.length

  const handleSave = async () => {
    const problems = saveProblems(form, journals)
    if (problems.unchecked.length || problems.noAction.length) {
      const all = [...problems.unchecked, ...problems.noAction]
      setHighlight(all)
      toast.error([problems.unchecked.length ? t.blockedUnchecked(problems.unchecked) : '', problems.noAction.length ? t.blockedAction(problems.noAction) : ''].filter(Boolean).join(' · '))
      document.getElementById(`cp-${all[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setHighlight([])
    setSaving(true)
    try {
      const eff: Record<string, any> = {}
      CONTROL_POINTS.forEach((p, i) => (eff[p.okKey] = statuses[i]))
      const packItems = specs.map((s) => {
        const sug = packSuggestion(s, journals).status
        return {
          id: s.id,
          nameUz: s.name.uz,
          nameSub: s.name.ru,
          packWeight: s.pack.uz,
          weightTolerance: s.tolerance.uz,
          statusOk: pack[s.id] ?? sug,
        }
      })
      const byId = (id: string) => packItems.find((p) => p.id === id)?.statusOk ?? null
      const formData = {
        ...form,
        ...eff,
        // observation fields kept in step with the status for older readers (Excel template)
        residualChlorine: eff.residualChlorineOk,
        dryingDry: eff.dryingOk,
        inspectionClean: eff.inspectionOk,
        sealingOk: eff.sealingStatusOk,
        inspectorTime: form.inspectorTime || nowTime(),
        packagingItems: packItems,
        packLemon: byId('lemon'),
        packCucumber: byId('cucumber'),
        packTomato: byId('tomato'),
        packIceberg: byId('iceberg'),
        packOnion: byId('onion'),
        packColeslaw: byId('coleslaw'),
        version: 2,
      }
      const payload = {
        date,
        shift,
        ...meta,
        supervisor: form.supervisorName || '',
        inspector: form.inspectorName || day?.user?.name || '',
        formData,
        ...(editingId ? { editReason: 'Kunlik checklist yangilandi' } : {}),
      }
      const res = await fetch(editingId ? `/api/daily-checklist/${editingId}` : '/api/daily-checklist', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 409) {
        toast.error(data.error)
        await loadDay(date, shift)
        return
      }
      if (!res.ok || data.success === false) throw new Error(data.error || 'Xatolik')
      setForm(formData)
      setEditingId(editingId ?? data.id)
      toast.success(t.saved)
      fetchHistory()
    } catch (e: any) {
      toast.error(e?.message || 'Saqlashda xatolik')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    if (!confirm(t.confirmReset)) return
    const blank: Record<string, any> = { inspectorName: day?.user?.name || '' }
    setForm({ ...blank, ...prefillFromJournals(journals, blank) })
    setPack({})
    setHighlight([])
  }

  const openFromArchive = (doc: any) => {
    setShift(doc.shift === '2' ? '2' : '1')
    setDate(doc.date)
    setView('form')
  }

  const shiftBtn = (s: '1' | '2') => (
    <button
      key={s}
      type="button"
      onClick={() => setShift(s)}
      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${shift === s ? 'bg-white text-slate-900 shadow-sm dark:bg-dark-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
    >
      {s}-{t.shift}
    </button>
  )

  return (
    <div className="animate-enter space-y-4 pb-24">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <ClipboardCheck size={20} />
          </span>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">{t.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <PillTabs
            tabs={[
              { id: 'form' as const, label: t.tabForm, icon: ClipboardCheck },
              { id: 'archive' as const, label: t.tabArchive, icon: Database, count: history.length },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>

      {view === 'form' ? (
        <>
          {/* Day + shift + summary */}
          <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 dark:border-dark-700">
                <CalendarDays size={16} className="text-slate-400" />
                <input type="date" value={date} max={todayTashkent()} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white" />
              </label>
              <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-dark-800">{(['1', '2'] as const).map(shiftBtn)}</div>
              {loading ? (
                <Loader2 size={18} className="animate-spin text-slate-400" />
              ) : (
                <>
                  <Badge tone={editingId ? 'blue' : 'slate'}>{editingId ? t.editing : t.newOne}</Badge>
                  <Badge tone="emerald">
                    {t.ok}: {okCount}/{CONTROL_POINTS.length}
                  </Badge>
                  {failCount > 0 && <Badge tone="red">{t.fail}: {failCount}</Badge>}
                  {CONTROL_POINTS.length - okCount - failCount > 0 && <Badge tone="amber">{t.unchecked}: {CONTROL_POINTS.length - okCount - failCount}</Badge>}
                </>
              )}
            </div>

            {!loading && (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                {journalCount > 0 ? (
                  <span className="flex items-center gap-1.5">
                    <FileSpreadsheet size={13} className="text-emerald-600" />
                    {t.fromJournals}: {[
                      journals.disinfection.length && `${t.jDis} ${journals.disinfection.length}`,
                      journals.fssc.length && `${t.jPack} ${journals.fssc.length}`,
                      journals.calibration.length && `${t.jCal} ${journals.calibration.length}`,
                      journals.process.length && `${t.jTemp} ${journals.process.length}`,
                      journals.rawTemp.length && `${t.jRaw} ${journals.rawTemp.length}`,
                    ].filter(Boolean).join(', ')}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-amber-600">
                    <AlertTriangle size={13} />
                    {t.noJournals}
                  </span>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <span className={label}>{t.line}</span>
                <input list="dc-lines" value={meta.lineName} onChange={(e) => setMeta({ ...meta, lineName: e.target.value })} className={input} />
                <datalist id="dc-lines">{day?.lines.map((l) => <option key={l} value={l} />)}</datalist>
              </div>
              <div>
                <span className={label}>{t.batch}</span>
                <input list="dc-batches" value={meta.batchNumber} onChange={(e) => setMeta({ ...meta, batchNumber: e.target.value })} className={input} />
                <datalist id="dc-batches">{day?.batches.map((b) => <option key={b} value={b} />)}</datalist>
              </div>
              <div>
                <span className={label}>
                  {t.brak}
                  {brakFromPlan && <span className="ml-1 font-normal text-emerald-600">· {t.fromPlan}</span>}
                </span>
                <input inputMode="decimal" value={meta.rejectedKg} onChange={(e) => { setMeta({ ...meta, rejectedKg: e.target.value }); setBrakFromPlan(false) }} className={input} />
              </div>
              <div>
                <span className={label}>{t.boxes}</span>
                <input inputMode="numeric" value={meta.totalOutputBox} onChange={(e) => setMeta({ ...meta, totalOutputBox: e.target.value })} className={input} />
              </div>
            </div>
          </div>

          {/* Control points */}
          <SectionCard title={t.points} icon={ClipboardCheck} tone="emerald" flush>
            {CONTROL_POINTS.map((p) => (
              <PointRow key={p.n} p={p} form={form} journals={journals} set={set} L={L} t={t} highlight={highlight.includes(p.n)} />
            ))}
          </SectionCard>

          {/* Packing per product */}
          <SectionCard title={t.packing} icon={Package} tone="blue" flush actions={!day?.plan && !loading ? <span className="text-xs text-slate-400">{t.noPlan}</span> : undefined}>
            {specs.map((s) => {
              const sug = packSuggestion(s, journals)
              const line = planLines.find((l) => l.group === s.group)
              const own = pack[s.id] ?? null
              const status = own ?? sug.status
              return (
                <div key={s.id} className={`flex flex-col gap-2 border-t border-slate-100 px-4 py-3 first:border-t-0 dark:border-dark-800 sm:flex-row sm:items-center sm:px-5 ${status === false ? 'bg-red-50/50 dark:bg-red-950/10' : ''}`}>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 dark:text-white">{s.name[L]}</div>
                    <div className="text-xs text-slate-500">
                      {s.pack[L]} · {s.tolerance[L]}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                      {line && (
                        <span>
                          {t.plan} {kg(line.plannedQty)}
                          {line.actualQty != null && ` · ${t.made} ${kg(line.actualQty)}`}
                        </span>
                      )}
                      {sug.checks > 0 && (
                        <span className={sug.status === false ? 'text-red-600' : ''}>
                          {t.journal}: {sug.checks} {t.measured}
                          {sug.worstG != null && `, ${t.worst} ${sug.worstG} g`}
                        </span>
                      )}
                    </div>
                  </div>
                  <StatusToggle own={own} suggested={sug.status} onChange={(v) => setPack((prev) => ({ ...prev, [s.id]: v }))} t={t} />
                </div>
              )
            })}
          </SectionCard>

          {/* Sign-off */}
          <SectionCard title={t.signoff} icon={Check} tone="slate">
            <div className="grid gap-3 md:grid-cols-3">
              {[
                { name: 'inspectorName', time: 'inspectorTime', title: t.inspector },
                { name: 'supervisorName', time: 'supervisorTime', title: t.supervisor },
                { name: 'qaEngineerName', time: 'qaEngineerTime', title: t.qa },
              ].map((r) => (
                <div key={r.name}>
                  <span className={label}>{r.title}</span>
                  <div className="flex gap-2">
                    <input value={form[r.name] ?? ''} onChange={(e) => set({ [r.name]: e.target.value })} className={`${input} min-w-0 flex-1`} />
                    <input type="time" value={form[r.time] ?? ''} onChange={(e) => set({ [r.time]: e.target.value })} className={input.replace('w-full', 'w-28 shrink-0')} />
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* Actions */}
          <div className="sticky bottom-3 z-20 flex print:hidden flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur dark:border-dark-750 dark:bg-dark-900/95">
            <button type="button" onClick={handleReset} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-dark-800">
              <RotateCcw size={14} /> {t.reset}
            </button>
            <div className="flex items-center gap-2">
              {editingId && (
                <a href={`/api/daily-checklist/${editingId}/export`} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-300 dark:hover:bg-dark-800">
                  <Download size={14} /> {t.excel}
                </a>
              )}
              <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-300 dark:hover:bg-dark-800">
                <Printer size={14} /> {t.print}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || loading}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                {editingId ? t.update : t.save}
              </button>
            </div>
          </div>
        </>
      ) : (
        <SectionCard
          title={t.tabArchive}
          icon={Database}
          flush
          actions={
            <button type="button" onClick={fetchHistory} disabled={loadingHistory} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-dark-800">
              {loadingHistory ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
            </button>
          }
        >
          {history.length === 0 ? (
            <EmptyState icon={Database} title={t.archiveEmpty} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className={THEAD}>
                  <tr className="text-left">
                    <th className={TH}>{t.colDate}</th>
                    <th className={TH}>{t.colResult}</th>
                    <th className={`${TH} text-right`}>{t.brak}</th>
                    <th className={`${TH} text-right`}>{t.boxes}</th>
                    <th className={TH}>{t.colInspector}</th>
                    <th className={TH} />
                  </tr>
                </thead>
                <tbody>
                  {history.map((doc) => {
                    const s = summarize(doc.formData)
                    return (
                      <tr key={doc.id} className={TR}>
                        <td className={TD}>
                          <div className="font-semibold text-slate-900 dark:text-white">{dmy(doc.date)}</div>
                          <div className="text-xs text-slate-500">
                            {doc.shift}-{t.shift}
                            {doc.lineName ? ` · ${doc.lineName}` : ''}
                          </div>
                        </td>
                        <td className={TD}>
                          <div className="flex flex-wrap gap-1">
                            <Badge tone="emerald">{t.ok} {s.ok}</Badge>
                            {s.fail > 0 && <Badge tone="red">{t.fail} {s.fail}</Badge>}
                            {s.unchecked > 0 && <Badge tone="amber">{t.unchecked} {s.unchecked}</Badge>}
                          </div>
                          {s.failed.length > 0 && <div className="mt-1 text-xs text-red-600">{s.failed.join(', ')}</div>}
                        </td>
                        <td className={`${TD} text-right font-mono`}>{doc.rejectedKg ?? '—'}</td>
                        <td className={`${TD} text-right font-mono`}>{doc.totalOutputBox ?? '—'}</td>
                        <td className={`${TD} text-xs text-slate-600 dark:text-slate-300`}>{doc.inspector || '—'}</td>
                        <td className={`${TD} text-right`}>
                          <div className="flex justify-end gap-1.5">
                            <button type="button" onClick={() => openFromArchive(doc)} className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-300">
                              {t.open}
                            </button>
                            <a href={`/api/daily-checklist/${doc.id}/export`} className="rounded-lg border border-emerald-200 px-2 py-1 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400" title={t.excel}>
                              <Download size={14} />
                            </a>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  )
}
