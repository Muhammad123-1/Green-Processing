'use client'

/**
 * «Control centre»: who has not confirmed yet, the differences and the director's decision on each, the day
 * by material, the people over 30 days and what was sent to whom. Quality control only reads it, apart from
 * its own conclusion on goods refused for quality.
 */
import React, { useCallback, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, Gavel, Loader2, MessageSquare, RefreshCw, Scale, Settings2, ShieldCheck, Users } from 'lucide-react'
import { Badge, EmptyState, PageHeader, SectionCard, StatCard, TD, TH, THEAD, TR, type Tone } from '@/components/common/PageKit'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { materialName, validReason } from '@/lib/chainControl'
import ChainModal from './ChainModal'
import { AskWindow } from './WarehouseIssuePanel'
import { BTN, INPUT, NOTE_RED, REJECT_LABELS, api, fmtQty, hhmm, minutesText, sideName, useNow, usePolled, type ChainCase } from './chainClient'

interface Control {
  date: string
  settings: { enabled: boolean; chainStartDate: string | null; smsMode: string }
  smsLimitReached: boolean
  waiting: {
    id: number
    number: string
    status: string
    expenseField: string | null
    product: string
    qty: number | null
    unit: string
    issuedBy: string | null
    receivedBy: string | null
    receiverRole: string | null
    since: string
    dueAt: string | null
    level: number
    legacy: boolean
    lastSms: { recipientName: string; status: string; createdAt: string } | null
  }[]
  cases: ChainCase[]
  materials: { expenseField: string | null; name: string; unit: string; issued: number; received: number; pending: number; diff: number; documents: number }[]
  people: { id: number; name: string; accepted: number; avgMinutes: number | null; late: number; cases: number; caseKg: number }[]
  dispatches: { id: number; channel: string; recipientName: string; phone: string | null; text: string; status: string; error: string | null; createdAt: string }[]
  staff: { id: number; name: string; role: string }[]
}

const RESOLUTIONS: Record<string, { uz: string; ru: string; hintUz: string; hintRu: string }> = {
  ISSUER_ERROR: { uz: "Sklad noto'g'ri yozgan", ru: 'Ошибка склада', hintUz: "Sex tortgan miqdor to'g'ri", hintRu: 'Верно то, что взвесил получатель' },
  RECEIVER_ERROR: { uz: "Qabul qiluvchi noto'g'ri tortgan", ru: 'Ошибка получателя', hintUz: "Sklad yozgan miqdor to'g'ri", hintRu: 'Верно то, что записал склад' },
  LOSS: { uz: "Yo'qotish", ru: 'Потеря', hintUz: "Ikkalasi to'g'ri, orada yo'qolgan", hintRu: 'Верны оба, разница потеряна' },
  RETURNED: { uz: 'Skladga qaytgan', ru: 'Вернулось на склад', hintUz: 'Hech narsa berilmagan hisoblanadi', hintRu: 'Считается, что выдачи не было' },
}
const LOSS_TYPES: Record<string, [string, string]> = {
  NATURAL: ["Tabiiy (qurish, to'kilish)", 'Естественная (усушка, утряска)'],
  RESPONSIBLE: ['Aybdor xodim bor', 'Есть ответственный'],
  UNKNOWN: ["Sababi noma'lum", 'Причина неизвестна'],
}
const CASE_STATUS: Record<string, { tone: Tone; uz: string; ru: string }> = {
  OPEN: { tone: 'amber', uz: 'Izoh kutilmoqda', ru: 'Ждём объяснения' },
  EXPLAINED: { tone: 'blue', uz: 'Qaror kutilmoqda', ru: 'Ждёт решения' },
  RESOLVED: { tone: 'emerald', uz: 'Hal qilingan', ru: 'Решено' },
}
const SEND_STATUS: Record<string, { tone: Tone; uz: string; ru: string }> = {
  QUEUED: { tone: 'slate', uz: 'Navbatda', ru: 'В очереди' },
  SENDING: { tone: 'slate', uz: 'Yuborilmoqda', ru: 'Отправляется' },
  SENT: { tone: 'blue', uz: 'Yuborildi', ru: 'Отправлено' },
  DELIVERED: { tone: 'emerald', uz: 'Yetib bordi', ru: 'Доставлено' },
  FAILED: { tone: 'red', uz: 'Xato', ru: 'Ошибка' },
  SKIPPED: { tone: 'slate', uz: 'Yuborilmadi', ru: 'Не отправлялось' },
}

/** received minus issued: «-10» means ten less than the warehouse wrote */
const signed = (n: number) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${fmtQty(Math.abs(n))}`)

type Open = { kind: 'resolve' | 'qc' | 'explain'; case: ChainCase }

export default function ControlCentre({ canManage }: { canManage: boolean }) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const [date, setDate] = useState('')
  const load = useCallback(() => api<Control>(`/api/chain/control${date ? `?date=${date}` : ''}`), [date])
  const { data, error, reload } = usePolled(load)
  const [open, setOpen] = useState<Open | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const now = useNow()
  const name = (field: string | null, fallback: string) => materialName(field, fallback, lang === 'ru')
  const done = () => {
    close()
    void reload()
  }

  const cases = [...(data?.cases ?? [])].sort((a, b) => Number(a.status === 'RESOLVED') - Number(b.status === 'RESOLVED') || b.id - a.id)
  const openCases = cases.filter((c) => c.status !== 'RESOLVED')
  const waiting = data?.waiting ?? []
  const late = waiting.filter((w) => w.dueAt && new Date(w.dueAt).getTime() < now)

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-12">
      <PageHeader
        chip={formatDual('Direktor', 'Директор', 'Director')}
        chipIcon={ShieldCheck}
        tone="indigo"
        title={formatDual('Nazorat markazi', 'Центр контроля', 'Control centre')}
        actions={
          <>
            {canManage && (
              <Link href="/settings?tab=chain" className={`${BTN} border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-300 dark:hover:bg-dark-800`}>
                <Settings2 size={15} /> {formatDual('Sozlash', 'Настроить', 'Set up')}
              </Link>
            )}
            <button type="button" onClick={() => void reload()} aria-label={formatDual('Yangilash', 'Обновить', 'Refresh')} className={`${BTN} border border-slate-200 px-3 text-slate-500 hover:bg-slate-50 dark:border-dark-700 dark:hover:bg-dark-800`}>
              <RefreshCw size={16} />
            </button>
          </>
        }
      />
      {error && <div className={NOTE_RED}>{error}</div>}
      {!data ? (
        !error && <Loader2 className="mx-auto my-16 animate-spin text-slate-400" size={32} />
      ) : (
        <>
          {!data.settings.enabled && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              {formatDual("Tasdiqlash zanjiri hali yoqilmagan: chiqim avvalgidek qo'lda yoziladi.", 'Цепочка подтверждения ещё не включена: расход пишется вручную, как раньше.')}
            </div>
          )}
          {data.smsLimitReached && <div className={NOTE_RED}>{formatDual("Bugungi SMS limiti tugadi: qolgan xabarlar yuborilmadi.", 'Дневной лимит SMS исчерпан: остальные сообщения не отправлены.')}</div>}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={formatDual('Kutilayotgan tasdiqlar', 'Ждут подтверждения')} value={waiting.length} icon={Clock} tone="amber" />
            <StatCard label={formatDual('Kechikkan', 'Просрочено')} value={late.length} icon={AlertTriangle} tone="red" valueTone={late.length ? 'red' : undefined} />
            <StatCard label={formatDual('Ochiq farqlar', 'Открытые расхождения')} value={openCases.length} icon={Scale} tone="indigo" valueTone={openCases.length ? 'red' : undefined} />
            <StatCard label={formatDual('SMS rejimi', 'Режим SMS')} value={data.settings.smsMode === 'LIVE' ? formatDual('Yoqilgan', 'Включён') : formatDual('Sinov', 'Тест')} icon={MessageSquare} />
          </div>

          <SectionCard title={formatDual('Kutilayotgan tasdiqlar', 'Ждут подтверждения')} icon={Clock} tone="amber" flush>
            {!waiting.length ? (
              <EmptyState icon={CheckCircle2} title={formatDual('Hammasi tasdiqlangan', 'Всё подтверждено')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className={THEAD}>
                    <tr className="text-left">
                      <th className={TH}>{formatDual('Hujjat', 'Документ')}</th>
                      <th className={TH}>{formatDual('Kimdan → kimga', 'От кого → кому')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Miqdor', 'Кол-во')}</th>
                      <th className={TH}>{formatDual('Kutmoqda', 'Ждёт')}</th>
                      <th className={TH}>{formatDual('Ogohlantirish', 'Напоминания')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {waiting.map((w) => {
                      const claim = w.status === 'CLAIMED'
                      const isLate = w.dueAt != null && new Date(w.dueAt).getTime() < now
                      return (
                        <tr key={w.id} className={TR}>
                          <td className={TD}>
                            <b className="text-slate-900 dark:text-white">{name(w.expenseField, w.product)}</b>
                            <div className="text-xs text-slate-400">{w.number}</div>
                          </td>
                          <td className={TD}>
                            {claim ? (
                              <>
                                {sideName(w.receiverRole, formatDual)} ({w.receivedBy || '—'}) → {formatDual('sklad tasdiqlashi kerak', 'должен подтвердить склад')}
                              </>
                            ) : (
                              <>
                                {w.issuedBy || '—'} → {sideName(w.receiverRole, formatDual)}
                              </>
                            )}
                          </td>
                          <td className={`${TD} text-right font-bold`}>
                            {fmtQty(w.qty)} {formatUnit(w.unit)}
                          </td>
                          <td className={TD}>
                            <Badge tone={isLate ? 'red' : 'amber'} icon={Clock}>
                              {minutesText(Math.max(0, Math.round((now - new Date(w.since).getTime()) / 60_000)), formatDual)}
                            </Badge>
                          </td>
                          <td className={`${TD} text-xs text-slate-500`}>
                            {w.legacy ? (
                              formatDual('Zanjirdan oldingi hujjat', 'Документ до включения цепочки')
                            ) : (
                              <>
                                {w.level > 0 ? `${w.level}-${formatDual('daraja', 'уровень')}` : formatDual("hali yo'q", 'ещё нет')}
                                {w.lastSms && ` · ${w.lastSms.recipientName}, ${hhmm(w.lastSms.createdAt)}`}
                              </>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title={formatDual('Farq ishlari', 'Дела о расхождениях')} icon={Scale} tone="indigo">
            {!cases.length ? (
              <EmptyState icon={CheckCircle2} title={formatDual("Farq yo'q", 'Расхождений нет')} />
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {cases.map((c) => (
                  <CaseCard key={c.id} c={c} onOpen={(kind) => setOpen({ kind, case: c })} />
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={formatDual('Kun kesimida', 'За день')}
            icon={CalendarDays}
            tone="blue"
            flush
            actions={<input type="date" value={date || data.date} onChange={(e) => setDate(e.target.value)} aria-label={formatDual('Sana', 'Дата')} className={`${INPUT} !w-auto py-1.5`} />}
          >
            {!data.materials.length ? (
              <EmptyState icon={CalendarDays} title={formatDual("Bu kunda hujjat yo'q", 'В этот день документов нет')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className={THEAD}>
                    <tr className="text-left">
                      <th className={TH}>{formatDual('Material', 'Материал')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Berildi', 'Выдано')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Qabul qilindi', 'Принято')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Farq', 'Разница')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Kutilmoqda', 'Ожидает')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.materials.map((m) => (
                      <tr key={m.expenseField ?? m.name} className={TR}>
                        <td className={`${TD} font-semibold text-slate-900 dark:text-white`}>
                          {name(m.expenseField, m.name)} <span className="text-xs font-normal text-slate-400">· {m.documents} {formatDual('hujjat', 'док.')}</span>
                        </td>
                        <td className={`${TD} text-right`}>{fmtQty(m.issued)} {formatUnit(m.unit)}</td>
                        <td className={`${TD} text-right`}>{fmtQty(m.received)} {formatUnit(m.unit)}</td>
                        <td className={`${TD} text-right font-bold ${m.diff ? 'text-red-600' : 'text-slate-400'}`}>{signed(-m.diff)}</td>
                        <td className={`${TD} text-right ${m.pending ? 'font-semibold text-amber-600' : 'text-slate-400'}`}>{m.pending ? `${fmtQty(m.pending)} ${formatUnit(m.unit)}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title={formatDual('Odamlar kesimida (30 kun)', 'По людям (30 дней)')} icon={Users} flush>
            {!data.people.length ? (
              <EmptyState icon={Users} title={formatDual("Hali ma'lumot yo'q", 'Данных пока нет')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className={THEAD}>
                    <tr className="text-left">
                      <th className={TH}>{formatDual('Xodim', 'Сотрудник')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Qabul qilgan', 'Принял(а)')}</th>
                      <th className={`${TH} text-right`}>{formatDual("O'rtacha vaqt", 'Среднее время')}</th>
                      <th className={`${TH} text-right`}>{formatDual("Muddati o'tgan", 'Просрочено')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Farq ishlari', 'Расхождения')}</th>
                      <th className={`${TH} text-right`}>{formatDual('Farq jami', 'Сумма разниц')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.people.map((p) => (
                      <tr key={p.id} className={TR}>
                        <td className={`${TD} font-semibold text-slate-900 dark:text-white`}>{p.name}</td>
                        <td className={`${TD} text-right`}>{p.accepted}</td>
                        <td className={`${TD} text-right`}>{p.avgMinutes == null ? '—' : minutesText(p.avgMinutes, formatDual)}</td>
                        <td className={`${TD} text-right ${p.late ? 'font-bold text-red-600' : ''}`}>{p.late}</td>
                        <td className={`${TD} text-right ${p.cases ? 'font-bold' : ''}`}>{p.cases}</td>
                        <td className={`${TD} text-right`}>{fmtQty(p.caseKg)} {formatUnit('kg')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title={formatDual('Xabarlar jurnali', 'Журнал сообщений')} icon={MessageSquare} flush>
            {!data.dispatches.length ? (
              <EmptyState icon={MessageSquare} title={formatDual("Xabar yuborilmagan", 'Сообщений не было')} />
            ) : (
              <ul className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto dark:divide-dark-800">
                {data.dispatches.map((d) => {
                  const v = SEND_STATUS[d.status] ?? SEND_STATUS.QUEUED
                  return (
                    <li key={d.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 text-sm sm:px-5">
                      <span className="w-24 text-xs text-slate-400">
                        {new Date(d.createdAt).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit' })} {hhmm(d.createdAt)}
                      </span>
                      <span className="min-w-[200px] flex-1">
                        <b className="text-slate-900 dark:text-white">{d.recipientName}</b> <span className="text-xs text-slate-400">{d.channel === 'SMS' ? `SMS ${d.phone ?? ''}` : 'Telegram'}</span>
                        <span className="block text-xs text-slate-500">{d.text}</span>
                        {d.error && <span className="block text-xs text-slate-400">{d.error}</span>}
                      </span>
                      <Badge tone={v.tone}>{formatDual(v.uz, v.ru)}</Badge>
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>
          {open?.kind === 'explain' && <AskWindow ask={{ kind: 'explain', case: open.case }} nameOf={() => ''} onClose={close} onDone={done} />}
          {open && open.kind !== 'explain' && <DecideWindow open={open} staff={data.staff} onClose={close} onDone={done} />}
        </>
      )}
    </div>
  )
}

function CaseFacts({ c }: { c: ChainCase }) {
  const { formatDual, formatUnit } = useLanguage()
  const u = formatUnit(c.unit)
  return (
    <div className="space-y-2 text-sm">
      <div className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            [c.issuerName, formatDual('berdi', 'выдал(а)'), fmtQty(c.issuedQty), ''],
            [c.receiverName, formatDual('oldi', 'получил(а)'), fmtQty(c.receivedQty), ''],
            [formatDual('Farq', 'Разница'), '', signed(-c.diffQty), 'text-red-600'],
          ] as const
        ).map(([who, what, qty, cls], i) => (
          <div key={i} className="rounded-xl bg-slate-50 p-2 dark:bg-dark-850">
            <div className={`text-lg font-extrabold ${cls || 'text-slate-900 dark:text-white'}`}>
              {qty} <span className="text-xs font-semibold text-slate-400">{u}</span>
            </div>
            <div className="truncate text-[11px] text-slate-500" title={who}>
              {who} {what}
            </div>
          </div>
        ))}
      </div>
      <p className="text-slate-600 dark:text-slate-300">
        <b>{c.receiverName}:</b> {c.rejectCategory ? `${formatDual(...(REJECT_LABELS[c.rejectCategory] ?? REJECT_LABELS.OTHER))}. ` : ''}
        {c.receiverReason || '—'}
      </p>
      <p className="text-slate-600 dark:text-slate-300">
        <b>{c.issuerName}:</b> {c.issuerExplanation || <span className="text-slate-400">{c.settled ? formatDual("izoh yozmadi, muddati o'tdi", 'не объяснил(а), срок прошёл') : formatDual('izoh kutilmoqda', 'ждём объяснения')}</span>}
        {c.issuerConfirmedReturn && <span className="font-semibold text-emerald-700 dark:text-emerald-300"> · {formatDual('mahsulot skladga qaytgan', 'товар вернулся на склад')}</span>}
      </p>
      {c.qcNote && (
        <p className="text-slate-600 dark:text-slate-300">
          <b>{formatDual('Sifat nazorati', 'Контроль качества')}{c.qcByName ? ` (${c.qcByName})` : ''}:</b> {c.qcNote}
        </p>
      )}
    </div>
  )
}

function CaseCard({ c, onOpen }: { c: ChainCase; onOpen: (kind: Open['kind']) => void }) {
  const { formatDual, formatUnit, lang } = useLanguage()
  const v = CASE_STATUS[c.status] ?? CASE_STATUS.OPEN
  const r = c.resolution ? RESOLUTIONS[c.resolution] : null
  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-4 ${c.status === 'RESOLVED' ? 'border-slate-200 opacity-80 dark:border-dark-750' : 'border-red-200 dark:border-red-900/50'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <b className="text-slate-900 dark:text-white">{materialName(c.expenseField, c.materialName, lang === 'ru')}</b>
          <span className="ml-2 text-xs text-slate-400">
            {c.number} · {c.workDate}
          </span>
        </div>
        <Badge tone={v.tone}>{formatDual(v.uz, v.ru)}</Badge>
      </div>
      <CaseFacts c={c} />
      {r && (
        <p className="rounded-xl bg-emerald-50 p-2.5 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          <b>
            {formatDual(r.uz, r.ru)}
            {c.lossQty ? `: ${fmtQty(c.lossQty)} ${formatUnit(c.unit)}` : ''}
          </b>
          {c.lossType && LOSS_TYPES[c.lossType] ? ` (${formatDual(...LOSS_TYPES[c.lossType])})` : ''} — {c.resolutionNote} <span className="text-xs opacity-70">{c.resolvedByName}</span>
        </p>
      )}
      {(c.can.resolve || c.can.qcReview || c.can.explain) && c.status !== 'RESOLVED' && (
        <div className="mt-auto flex flex-wrap items-center gap-2">
          {c.can.explain && (
            <button type="button" onClick={() => onOpen('explain')} className={`${BTN} bg-red-600 text-white hover:bg-red-500`}>
              <MessageSquare size={15} /> {formatDual('Izoh yozish', 'Объяснить')}
            </button>
          )}
          {c.can.qcReview && (
            <button type="button" onClick={() => onOpen('qc')} className={`${BTN} bg-blue-600 text-white hover:bg-blue-500`}>
              <ShieldCheck size={15} /> {formatDual('Sifat xulosasi', 'Заключение о качестве')}
            </button>
          )}
          {c.can.resolve && (
            <button type="button" disabled={!c.settled} onClick={() => onOpen('resolve')} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
              <Gavel size={15} /> {formatDual('Hal qilish', 'Решить')}
            </button>
          )}
          {c.can.resolve && !c.settled && (
            <span className="text-xs text-slate-500">
              {formatDual('Avval bergan tomon izoh yozadi', 'Сначала объясняет выдавшая сторона')}
              {c.explainDueAt && ` (${formatDual('muddat', 'срок')} ${hhmm(c.explainDueAt)})`}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function DecideWindow({ open, staff, onClose, onDone }: { open: Open; staff: Control['staff']; onClose: () => void; onDone: () => void }) {
  const { formatDual } = useLanguage()
  const c = open.case
  const [choice, setChoice] = useState('')
  const [lossType, setLossType] = useState('')
  const [person, setPerson] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const decide = open.kind === 'resolve'
  const ready = validReason(note) && (!decide || (Boolean(choice) && (choice !== 'LOSS' || (Boolean(lossType) && (lossType !== 'RESPONSIBLE' || Boolean(person))))))
  const on = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30'
  const off = 'border-slate-200 dark:border-dark-700'

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setMessage('')
    try {
      if (decide) await api(`/api/chain/cases/${c.id}/resolve`, { resolution: choice, lossType: choice === 'LOSS' ? lossType : null, responsibleUserId: choice === 'LOSS' && lossType === 'RESPONSIBLE' ? Number(person) : null, note })
      else await api(`/api/chain/cases/${c.id}/qc-review`, { note })
      toast.success(formatDual('Saqlandi', 'Сохранено'))
      onDone()
    } catch (err: any) {
      setMessage(err.message)
      setBusy(false)
    }
  }
  return (
    <ChainModal title={`${c.number} · ${decide ? formatDual('Hal qilish', 'Решение') : formatDual('Sifat xulosasi', 'Заключение о качестве')}`} onClose={onClose}>
      <form onSubmit={send} className="space-y-4">
        <CaseFacts c={c} />
        {decide && (
          <div className="grid gap-2">
            {c.resolutions.map((k) => (
              <button key={k} type="button" aria-pressed={choice === k} onClick={() => setChoice(k)} className={`rounded-xl border-2 px-4 py-2.5 text-left ${choice === k ? on : off}`}>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{formatDual(RESOLUTIONS[k].uz, RESOLUTIONS[k].ru)}</div>
                <div className="text-xs text-slate-500">{formatDual(RESOLUTIONS[k].hintUz, RESOLUTIONS[k].hintRu)}</div>
              </button>
            ))}
          </div>
        )}
        {choice === 'LOSS' && (
          <div className="grid gap-2">
            <select value={lossType} onChange={(e) => setLossType(e.target.value)} aria-label={formatDual("Yo'qotish turi", 'Вид потери')} className={INPUT}>
              <option value="">{formatDual("Yo'qotish turi", 'Вид потери')}</option>
              {Object.entries(LOSS_TYPES).map(([k, l]) => (
                <option key={k} value={k}>
                  {formatDual(...l)}
                </option>
              ))}
            </select>
            {lossType === 'RESPONSIBLE' && (
              <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label={formatDual('Javobgar xodim', 'Ответственный')} className={INPUT}>
                <option value="">{formatDual('Javobgar xodim', 'Ответственный')}</option>
                {staff.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={formatDual('Izoh (kamida 10 ta harf)', 'Комментарий (не меньше 10 букв)')} className={INPUT} />
        {message && <div className={NOTE_RED}>{message}</div>}
        <button type="submit" disabled={!ready || busy} className={`${BTN} w-full bg-emerald-600 py-3 text-white hover:bg-emerald-500`}>
          {busy && <Loader2 size={16} className="animate-spin" />} {formatDual('Saqlash', 'Сохранить')}
        </button>
      </form>
    </ChainModal>
  )
}

/** The small line on the director's home page. */
export function ControlWidget() {
  const { formatDual } = useLanguage()
  const load = useCallback(() => api<{ openCases: number; overdueTasks: number }>('/api/chain/control?summary=1'), [])
  const { data } = usePolled(load, 60)
  if (!data) return null
  const alarm = data.openCases + data.overdueTasks > 0
  return (
    <Link
      href="/director/control"
      className={`flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border px-4 py-3 text-sm font-semibold transition-colors ${
        alarm ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-dark-750 dark:bg-dark-900 dark:text-slate-300'
      }`}
    >
      <ShieldCheck size={17} />
      <span>
        {formatDual('Ochiq farqlar', 'Открытые расхождения', 'Open differences')}: <b>{data.openCases}</b>
      </span>
      <span>
        {formatDual('Kechikkan tasdiqlar', 'Просроченные подтверждения', 'Overdue confirmations')}: <b>{data.overdueTasks}</b>
      </span>
    </Link>
  )
}
