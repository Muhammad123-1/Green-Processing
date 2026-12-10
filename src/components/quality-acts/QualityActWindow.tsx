'use client'

/**
 * One quality decision act («Акт условной приемки» / «Акт забраковки») laid out as the paper form:
 * the system's data, the controller's text, the commission's electronic signatures and the
 * director's approval. Print gives the same page on paper.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Loader2, PenLine, Printer, RotateCcw, Save, X } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import {
  QUALITY_ACT_COMPANY,
  QUALITY_ACT_DOC,
  QUALITY_ACT_SIGNERS,
  canEditQualityAct,
  canSignSlot,
  ruActDate,
  type QualityActKind,
  type QualityActSignature,
  type QualityActSnapshot,
} from '@/lib/qualityActs'

export interface QualityActData {
  id: number
  kind: QualityActKind
  actNumber: string
  actDate: string
  incomingActId: number | null
  status: string
  snapshot: QualityActSnapshot
  findings: string | null
  decision: string | null
  returnText: string | null
  disposalText: string | null
  signatures: Record<string, QualityActSignature>
  staleSlots: string[]
  missing: string[]
  history: { at: string; by: string; event: string; note: string | null }[]
}

type Lang = 'uz' | 'ru' | 'en'

export const QUALITY_ACT_STATUS: Record<string, { uz: string; ru: string; en: string; cls: string }> = {
  DRAFT: { uz: 'Imzolanmagan', ru: 'Не подписан', en: 'Not signed', cls: 'bg-slate-100 text-slate-700 dark:bg-dark-800 dark:text-slate-300' },
  SIGNING: { uz: 'Imzolanmoqda', ru: 'Подписывается', en: 'Being signed', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' },
  SIGNED: { uz: 'Komissiya imzoladi', ru: 'Комиссия подписала', en: 'Commission signed', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300' },
  APPROVED: { uz: 'Direktor tasdiqladi', ru: 'Утверждён директором', en: 'Approved by director', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' },
  CANCELLED: { uz: 'Bekor qilingan', ru: 'Отменён', en: 'Cancelled', cls: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' },
}

export const QUALITY_ACT_KIND_LABEL: Record<QualityActKind, { uz: string; ru: string; en: string }> = {
  CONDITIONAL: { uz: 'Shartli qabul akti', ru: 'Акт условной приёмки', en: 'Conditional acceptance act' },
  REJECTION: { uz: 'Rad etish (brak) akti', ru: 'Акт забраковки', en: 'Rejection act' },
}

const fmtNum = (n: number | null, digits = 1) => (n === null || n === undefined ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: digits }))
const fmtDateTime = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

/** the act as a printable HTML page (the paper form, signatures as electronic stamps) */
export function qualityActPrintHtml(a: QualityActData): string {
  const doc = QUALITY_ACT_DOC[a.kind]
  const d = ruActDate(a.actDate)
  const s = a.snapshot
  const sig = (slot: string) => {
    const x = a.signatures[slot]
    return x ? `<span class="stamp">✔ Подписано электронно: ${esc(x.userName)}, ${esc(fmtDateTime(x.signedAt))}</span>` : '____________________'
  }
  const line = (label: string, value: string) => `<p><b>${esc(label)}:</b> <span class="val">${value}</span></p>`
  const members = QUALITY_ACT_SIGNERS.filter((x) => !x.approval)
    .map((m) => `<tr><td>${esc(m.person)} /подпись/</td><td>${sig(m.slot)}</td><td>${esc(m.position[a.kind])}</td></tr>`)
    .join('')
  const decision =
    a.kind === 'CONDITIONAL'
      ? `<p class="val block">${esc(a.decision || '—')}</p>`
      : `${line('Возврат', esc(a.returnText || '—'))}${line('Утилизация', esc(a.disposalText || '—'))}`
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(a.actNumber)}</title><style>
  body{font-family:'Times New Roman',serif;font-size:14px;color:#000;margin:24px 32px}
  table.head{width:100%;border-collapse:collapse;margin-bottom:14px}table.head td{border:1px solid #000;padding:4px 6px;font-size:11px;vertical-align:middle}
  .brand{font-weight:bold;font-size:16px;text-align:center;width:22%}.title{text-align:center;font-weight:bold;width:44%}
  .approve{text-align:right;margin:8px 0 16px}.h1{text-align:center;font-weight:bold;font-size:16px;margin:6px 0}
  .date{text-align:center;margin-bottom:14px}p{margin:6px 0}.val{border-bottom:1px solid #000;padding:0 4px}.block{display:block;min-height:20px}
  table.sign{width:100%;margin-top:22px;border-collapse:collapse}table.sign td{padding:8px 4px;vertical-align:bottom}
  .stamp{display:inline-block;border:1.5px solid #0a6b3d;color:#0a6b3d;border-radius:4px;padding:2px 6px;font-size:11px;font-family:Arial,sans-serif}
  .sys{margin-top:18px;font-size:10px;color:#444;font-family:Arial,sans-serif}</style></head><body>
  <table class="head"><tr><td class="brand" rowspan="4">GREEN PROCESSING</td><td class="title" rowspan="4">ДОКУМЕНТАЦИЯ СИСТЕМЫ МЕНЕДЖМЕНТА КАЧЕСТВА И БЕЗОПАСНОСТИ ПИЩЕВЫХ ПРОДУКТОВ</td><td>дата введения:</td><td>${doc.introduced}г</td></tr>
  <tr><td>обозначение:</td><td>${esc(doc.designation)}</td></tr><tr><td>дата планового пересмотра:</td><td>${doc.review}г</td></tr><tr><td>редакция</td><td>${doc.edition}</td></tr></table>
  <div class="approve">«УТВЕРЖДАЮ»<br>Директор ${esc(QUALITY_ACT_COMPANY)}<br>${sig('director')} С.М. Иминов</div>
  <div class="h1">АКТ № ${esc(a.actNumber)}<br>${esc(doc.title)}</div>
  <div class="date">От «${d.day}» ${d.month} ${d.year} г</div>
  ${line('Наименование предприятия', esc(QUALITY_ACT_COMPANY))}
  ${line('Наименование продукции', esc(s.productName))}
  ${line('Партия №', esc(s.batchNumber || '—'))}
  ${line('Поставщик', esc(s.supplierName))}
  ${line('Количество продукции в партии', `${fmtNum(s.quantity)} ${esc(s.unit)}`)}
  ${line('Цена за единицу', s.pricePerUnit === null ? '—' : `${fmtNum(s.pricePerUnit, 2)} сум/${esc(s.unit)}`)}
  ${line('Сумма партии', s.totalAmount === null ? '—' : `${fmtNum(s.totalAmount, 0)} сум`)}
  ${line('Акт входного контроля №', esc(s.incomingActNumber || '—'))}
  <p><b>3. ${a.kind === 'CONDITIONAL' ? 'Причины условной приёмки' : 'Причины забраковки'}:</b>${a.kind === 'CONDITIONAL' ? ' При осмотре данной партии членами комиссии было обнаружено:' : ''}</p>
  <p class="val block">${esc(a.findings || '—')}</p>
  <p><b>Решение и состав комиссии:</b></p>${decision}
  <table class="sign">${members}</table>
  <div class="sys">Документ сформирован в системе Green Processing ERP. Электронные подписи поставлены учётными записями пользователей.</div>
  </body></html>`
}

export default function QualityActWindow({
  actId,
  userRole,
  onClose,
  onChanged,
}: {
  actId: number
  userRole: string
  onClose: () => void
  onChanged?: () => void
}) {
  const { lang } = useLanguage()
  const lng: Lang = lang === 'ru' || lang === 'en' ? lang : 'uz'
  const t = (uz: string, ru: string, en: string) => (lng === 'ru' ? ru : lng === 'en' ? en : uz)
  const [act, setAct] = useState<QualityActData | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [texts, setTexts] = useState({ findings: '', decision: '', returnText: '', disposalText: '' })
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const take = (a: QualityActData) => {
    setAct(a)
    setTexts({ findings: a.findings || '', decision: a.decision || '', returnText: a.returnText || '', disposalText: a.disposalText || '' })
  }

  const load = useCallback(async () => {
    const res = await fetch(`/api/quality-acts/${actId}`, { cache: 'no-store' })
    const j = await res.json().catch(() => ({}))
    if (res.ok && j.act) take(j.act)
    else toast.error(j.error || 'Akt yuklanmadi')
  }, [actId])
  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const call = async (key: string, url: string, init: RequestInit, ok: string) => {
    setBusy(key)
    try {
      const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      take(j.act)
      toast.success(ok)
      onChanged?.()
    } catch (e: any) {
      toast.error(e?.message || 'Xatolik')
    } finally {
      setBusy(null)
    }
  }

  const print = () => {
    if (!act) return
    const w = window.open('', '_blank', 'width=900,height=1000')
    if (!w) return toast.error(t("Brauzer yangi oynani to'sib qo'ydi", 'Браузер заблокировал окно', 'The browser blocked the window'))
    w.document.write(qualityActPrintHtml(act))
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  if (!mounted) return null
  const doc = act ? QUALITY_ACT_DOC[act.kind] : null
  const editable = !!act && canEditQualityAct(userRole) && act.status !== 'APPROVED' && act.status !== 'CANCELLED'
  const dirty =
    !!act &&
    (texts.findings.trim() !== (act.findings || '') ||
      texts.decision.trim() !== (act.decision || '') ||
      texts.returnText.trim() !== (act.returnText || '') ||
      texts.disposalText.trim() !== (act.disposalText || ''))
  const anySigned = !!act && Object.keys(act.signatures).length > 0
  const d = act ? ruActDate(act.actDate) : null
  const s = act?.snapshot

  const field = (label: string, value: React.ReactNode) => (
    <div className="flex flex-wrap items-baseline gap-x-2 py-1">
      <span className="font-bold">{label}:</span>
      <span className="min-w-[200px] flex-1 border-b border-slate-400 px-1 dark:border-slate-600">{value}</span>
    </div>
  )
  const area = (key: keyof typeof texts, placeholder: string, chips: string[] = []) =>
    editable ? (
      <div className="space-y-1">
        <textarea
          value={texts[key]}
          onChange={(e) => setTexts((p) => ({ ...p, [key]: e.target.value }))}
          rows={2}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-300 bg-amber-50/40 p-2 font-sans text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-dark-700 dark:bg-dark-850 dark:text-white"
        />
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1 font-sans">
            {chips.map((c) => (
              <button key={c} type="button" onClick={() => setTexts((p) => ({ ...p, [key]: p[key] ? `${p[key]}; ${c}` : c }))} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-200 dark:bg-dark-800 dark:text-slate-300">
                + {c}
              </button>
            ))}
          </div>
        )}
      </div>
    ) : (
      <div className="min-h-[24px] border-b border-slate-400 px-1 dark:border-slate-600">{(act as any)?.[key] || '—'}</div>
    )

  const sigLine = (slot: string) => {
    if (!act) return null
    const signer = QUALITY_ACT_SIGNERS.find((x) => x.slot === slot)!
    const sig = act.signatures[slot]
    const mayAct = act.status !== 'CANCELLED'
    return (
      <div key={slot} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-dashed border-slate-200 py-2 dark:border-dark-750">
        <span className="w-36 shrink-0 font-bold">{signer.person}</span>
        <span className="text-xs text-slate-500">/подпись/</span>
        <span className="min-w-[230px] flex-1">
          {sig ? (
            <span className="inline-flex items-center gap-1.5 rounded border-2 border-emerald-700 px-2 py-0.5 font-sans text-xs font-bold text-emerald-700 dark:border-emerald-400 dark:text-emerald-300">
              <CheckCircle2 size={13} /> {t('Elektron imzo', 'Эл. подпись', 'E-signature')}: {sig.userName} · {fmtDateTime(sig.signedAt)}
            </span>
          ) : mayAct && canSignSlot(userRole, slot) ? (
            <button
              type="button"
              disabled={!!busy || dirty}
              title={dirty ? t("Avval matnni saqlang", 'Сначала сохраните текст', 'Save the text first') : ''}
              onClick={() => call(`sign:${slot}`, `/api/quality-acts/${act.id}/sign`, { method: 'POST', body: JSON.stringify({ slot }) }, t('Imzo qo‘yildi', 'Подписано', 'Signed'))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 font-sans text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {busy === `sign:${slot}` ? <Loader2 size={13} className="animate-spin" /> : <PenLine size={13} />}
              {signer.approval ? t('Tasdiqlash (imzo)', 'Утвердить (подпись)', 'Approve (sign)') : t('Imzo qo‘yish', 'Подписать', 'Sign')}
            </button>
          ) : (
            <span className="font-sans text-xs text-slate-400">____________________ {t('kutilmoqda', 'ожидается', 'pending')}</span>
          )}
          {sig && mayAct && (canSignSlot(userRole, slot) || userRole.toUpperCase() === 'ADMIN') && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => call(`un:${slot}`, `/api/quality-acts/${act.id}/sign?slot=${slot}`, { method: 'DELETE' }, t('Imzo qaytarildi', 'Подпись отозвана', 'Signature withdrawn'))}
              className="ml-2 inline-flex items-center gap-1 font-sans text-[11px] text-slate-400 hover:text-red-600"
              title={t('Imzoni qaytarib olish', 'Отозвать подпись', 'Withdraw signature')}
            >
              <RotateCcw size={11} />
            </button>
          )}
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400">{signer.position[act.kind]}</span>
      </div>
    )
  }

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-start justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl dark:bg-dark-900">
        {/* toolbar */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-dark-750 dark:bg-dark-900/95">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-black text-slate-900 dark:text-white">{act ? QUALITY_ACT_KIND_LABEL[act.kind][lng] : '…'}</span>
            {act && <span className="font-mono text-sm font-bold text-slate-500">№ {act.actNumber}</span>}
            {act && <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${QUALITY_ACT_STATUS[act.status]?.cls || ''}`}>{QUALITY_ACT_STATUS[act.status]?.[lng] || act.status}</span>}
          </div>
          <div className="flex items-center gap-2">
            {editable && dirty && (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => call('save', `/api/quality-acts/${act!.id}`, { method: 'PATCH', body: JSON.stringify(texts) }, t('Akt saqlandi', 'Акт сохранён', 'Act saved'))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {t('Saqlash', 'Сохранить', 'Save')}
              </button>
            )}
            <button type="button" onClick={print} disabled={!act} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:bg-dark-800 dark:text-slate-200">
              <Printer size={14} /> {t('Chop etish', 'Печать', 'Print')}
            </button>
            <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-dark-800">
              <X size={18} />
            </button>
          </div>
        </div>

        {!act || !doc || !s || !d ? (
          <div className="flex justify-center py-20">
            <Loader2 className="animate-spin text-emerald-600" />
          </div>
        ) : (
          <div className="space-y-4 p-4 sm:p-6">
            {editable && anySigned && dirty && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                {t("Matn o'zgarsa, qo'yilgan imzolar bekor bo'ladi va komissiya qayta imzolaydi.", 'Если изменить текст, подписи будут сняты и комиссия подпишет заново.', 'Changing the text clears the signatures; the commission signs again.')}
              </div>
            )}
            {act.missing.length > 0 && act.status !== 'CANCELLED' && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                {t("Imzolashdan oldin to'ldirilishi kerak", 'Перед подписанием заполните', 'Fill in before signing')}: {act.missing.join(', ')}
              </div>
            )}

            {/* the paper form */}
            <div className="rounded-xl border border-slate-300 bg-white p-4 font-serif text-[14px] leading-relaxed text-slate-900 dark:border-dark-700 dark:bg-dark-950 dark:text-slate-100 sm:p-6">
              <div className="grid grid-cols-[1fr_2fr_1.4fr] border border-slate-500 text-[11px]">
                <div className="flex items-center justify-center border-r border-slate-500 p-2 text-center text-sm font-black tracking-wide">GREEN PROCESSING</div>
                <div className="flex items-center justify-center border-r border-slate-500 p-2 text-center font-bold">ДОКУМЕНТАЦИЯ СИСТЕМЫ МЕНЕДЖМЕНТА КАЧЕСТВА И БЕЗОПАСНОСТИ ПИЩЕВЫХ ПРОДУКТОВ</div>
                <div className="divide-y divide-slate-400 px-2">
                  <div className="py-0.5">дата введения: {doc.introduced}г</div>
                  <div className="py-0.5">обозначение: {doc.designation}</div>
                  <div className="py-0.5">дата планового пересмотра: {doc.review}г</div>
                  <div className="py-0.5">редакция: {doc.edition}</div>
                </div>
              </div>

              <div className="mt-3 text-right text-[13px]">
                <div className="font-bold">«УТВЕРЖДАЮ»</div>
                <div>Директор {QUALITY_ACT_COMPANY}</div>
              </div>
              <div className="mt-1">{sigLine('director')}</div>

              <div className="mt-3 text-center text-base font-black">
                АКТ № {act.actNumber}
                <div>{doc.title}</div>
              </div>
              <div className="mb-3 text-center">
                От «{d.day}» {d.month} {d.year} г
              </div>

              {field('Наименование предприятия', QUALITY_ACT_COMPANY)}
              {field('Наименование продукции', s.productName)}
              {field('Партия №', s.batchNumber || '—')}
              {field('Поставщик', s.supplierName)}
              {field('Количество продукции в партии', `${fmtNum(s.quantity)} ${s.unit}`)}
              {field('Цена за единицу', s.pricePerUnit === null ? '—' : `${fmtNum(s.pricePerUnit, 2)} сум/${s.unit}`)}
              {field('Сумма партии', s.totalAmount === null ? '—' : `${fmtNum(s.totalAmount, 0)} сум`)}
              {field('Акт входного контроля №', s.incomingActNumber || '—')}
              <div className="mt-1 font-sans text-[11px] text-slate-400">
                {t("Yuqoridagilarni tizim kirim aktidan o'zi to'ldirdi", 'Заполнено системой из акта входного контроля', 'Filled by the system from the incoming act')}
              </div>

              <div className="mt-3 font-bold">
                3. {act.kind === 'CONDITIONAL' ? 'Причины условной приёмки:' : 'Причины забраковки:'}
                {act.kind === 'CONDITIONAL' && <span className="font-normal"> При осмотре данной партии членами комиссии было обнаружено:</span>}
              </div>
              {area('findings', 'Что обнаружено при осмотре партии…', ['гниль', 'механические повреждения', 'несоответствие калибра', 'превышение температуры', 'посторонний запах'])}

              <div className="mt-3 font-bold">Решение и состав комиссии:</div>
              {act.kind === 'CONDITIONAL' ? (
                area('decision', 'Решение комиссии…', ['Партию принять условно с переборкой (сортировкой) в цехе', 'Отходы после сортировки списать по акту', 'Сообщить поставщику о несоответствии'])
              ) : (
                <div className="space-y-2">
                  <div>
                    <span className="font-bold">Возврат:</span>
                    {area('returnText', 'Кому и что возвращается…', [`Партию вернуть поставщику (${s.supplierName})`, 'Вернуть частично'])}
                  </div>
                  <div>
                    <span className="font-bold">Утилизация:</span>
                    {area('disposalText', 'Что утилизируется и как…', ['Утилизировать с составлением акта', 'Не требуется'])}
                  </div>
                </div>
              )}

              <div className="mt-5">{QUALITY_ACT_SIGNERS.filter((x) => !x.approval).map((x) => sigLine(x.slot))}</div>
            </div>

            {act.history.length > 0 && (
              <details className="rounded-xl border border-slate-200 p-3 text-xs dark:border-dark-750">
                <summary className="cursor-pointer font-bold text-slate-600 dark:text-slate-300">{t('Akt tarixi', 'История акта', 'Act history')} ({act.history.length})</summary>
                <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-400">
                  {[...act.history].reverse().map((h, i) => (
                    <li key={i}>
                      <span className="font-mono">{fmtDateTime(h.at)}</span> · <b>{h.by}</b> · {h.event}
                      {h.note ? ` — ${h.note}` : ''}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
