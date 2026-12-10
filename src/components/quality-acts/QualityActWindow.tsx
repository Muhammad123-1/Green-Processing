'use client'

/**
 * One quality decision act («Акт условной приемки» / «Акт забраковки») laid out as the paper form:
 * the system's data, the controller's text, the signatures of quality control, the warehouse and
 * production (each person's own signature image), the director's approval and the photos taken with
 * the camera button. Print gives the same page on paper.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Loader2, PenLine, Printer, RotateCcw, Save, X } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import CameraCapture from './CameraCapture'
import {
  QUALITY_ACT_COMPANY,
  QUALITY_ACT_DOC,
  QUALITY_ACT_SIGNERS,
  canEditQualityAct,
  canSignSlot,
  isFinalQualityAct,
  isLockedQualityAct,
  QUALITY_ACT_ROLES,
  type QualityActPhoto,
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
  photos: QualityActPhoto[]
  staleSlots: string[]
  missing: string[]
  history: { at: string; by: string; event: string; note: string | null }[]
}

type Lang = 'uz' | 'ru' | 'en'

export const QUALITY_ACT_STATUS: Record<string, { uz: string; ru: string; en: string; cls: string }> = {
  DRAFT: { uz: 'Imzolanmagan', ru: 'Не подписан', en: 'Not signed', cls: 'bg-slate-100 text-slate-700 dark:bg-dark-800 dark:text-slate-300' },
  SIGNING: { uz: 'Imzolanmoqda', ru: 'Подписывается', en: 'Being signed', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' },
  SIGNED: { uz: 'Direktorda', ru: 'У директора', en: 'With the director', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300' },
  APPROVED: { uz: 'Tasdiqlandi', ru: 'Утверждён', en: 'Approved', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' },
  CANCELLED: { uz: 'Bekor qilingan', ru: 'Отменён', en: 'Cancelled', cls: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' },
}

export const QUALITY_ACT_KIND_LABEL: Record<QualityActKind, { uz: string; ru: string; en: string }> = {
  CONDITIONAL: { uz: 'Shartli qabul', ru: 'Условная приёмка', en: 'Conditional' },
  REJECTION: { uz: 'Rad etildi', ru: 'Забраковка', en: 'Rejected' },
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
    if (!x) return '____________________'
    return x.imageUrl
      ? `<img class="sigimg" src="${esc(x.imageUrl)}" alt=""><span class="when">${esc(fmtDateTime(x.signedAt))}</span>`
      : `<span class="stamp">✔ ${esc(x.userName)}, ${esc(fmtDateTime(x.signedAt))}</span>`
  }
  const line = (label: string, value: string) => `<p><b>${esc(label)}:</b> <span class="val">${value}</span></p>`
  const members = QUALITY_ACT_SIGNERS.filter((m) => !m.approval).map(
    (m) => `<tr><td>${esc(m.position[a.kind])}</td><td>${sig(m.slot)}</td><td>${esc(a.signatures[m.slot]?.userName || '')}</td></tr>`
  ).join('')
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
  .sigimg{height:42px;vertical-align:middle}.when{font-size:10px;color:#555;margin-left:6px;font-family:Arial,sans-serif}
  .stamp{display:inline-block;border:1.5px solid #0a6b3d;color:#0a6b3d;border-radius:4px;padding:2px 6px;font-size:11px;font-family:Arial,sans-serif}
  .photos{margin-top:16px;display:flex;flex-wrap:wrap;gap:8px}.photos img{height:160px;border:1px solid #999}
  .sys{margin-top:18px;font-size:10px;color:#444;font-family:Arial,sans-serif}</style></head><body>
  <table class="head"><tr><td class="brand" rowspan="4">GREEN PROCESSING</td><td class="title" rowspan="4">ДОКУМЕНТАЦИЯ СИСТЕМЫ МЕНЕДЖМЕНТА КАЧЕСТВА И БЕЗОПАСНОСТИ ПИЩЕВЫХ ПРОДУКТОВ</td><td>дата введения:</td><td>${doc.introduced}г</td></tr>
  <tr><td>обозначение:</td><td>${esc(doc.designation)}</td></tr><tr><td>дата планового пересмотра:</td><td>${doc.review}г</td></tr><tr><td>редакция</td><td>${doc.edition}</td></tr></table>
  <div class="approve">«УТВЕРЖДАЮ»<br>Директор ${esc(QUALITY_ACT_COMPANY)}<br>${sig('director')} ${esc(a.signatures.director?.userName || '')}</div>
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
  ${a.photos.length ? `<div class="photos">${a.photos.map((ph) => `<img src="${esc(ph.url)}" alt="">`).join('')}</div>` : ''}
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

  const canPhotograph = userRole.toUpperCase() === 'ADMIN' || QUALITY_ACT_ROLES.includes(userRole.toUpperCase())
  const addPhoto = async (file: File) => {
    if (!act) return
    setBusy('photo')
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`/api/quality-acts/${act.id}/photos`, { method: 'POST', body: form })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      take(j.act)
      toast.success(t('Rasm saqlandi', 'Фото сохранено', 'Photo saved'))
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
  const editable = !!act && canEditQualityAct(userRole) && !isFinalQualityAct(act.status) && act.status !== 'CANCELLED'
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
    const commissionDone = QUALITY_ACT_SIGNERS.filter((x) => !x.approval).every((x) => act.signatures[x.slot])
    // the departments sign until all three have; then only the director, and after him nobody
    const mayAct = act.status !== 'CANCELLED' && !isLockedQualityAct(act.status) && (signer.approval ? commissionDone : !isFinalQualityAct(act.status))
    return (
      <div key={slot} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-dashed border-slate-200 py-2 dark:border-dark-750">
        <span className="w-56 shrink-0 text-xs">{signer.position[act.kind]}</span>
        <span className="min-w-[230px] flex-1">
          {sig ? (
            <span className="inline-flex items-center gap-2 font-sans text-xs text-slate-500">
              {sig.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sig.imageUrl} alt="" className="h-10 max-w-[160px] object-contain dark:invert" />
              ) : (
                <CheckCircle2 size={14} className="text-emerald-600" />
              )}
              <span>
                <b className="text-slate-800 dark:text-slate-200">{sig.userName}</b> · {fmtDateTime(sig.signedAt)}
              </span>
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
              {signer.approval ? t('Imzo qo‘yib tasdiqlash (direktor)', 'Утвердить', 'Approve') : t('Imzo qo‘yib tasdiqlash', 'Подписать', 'Sign and confirm')}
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
        <span className="text-xs font-bold text-slate-500">{signer.label[lng]}</span>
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
                {t("Matn o'zgarsa, imzolar bekor bo'ladi.", 'При изменении текста подписи снимаются.', 'Changing the text clears the signatures.')}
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

            {/* photos of the batch / act, taken with the camera button; everybody sees them */}
            <div className="rounded-xl border border-slate-200 p-3 dark:border-dark-750">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t('Rasmlar', 'Фото', 'Photos')} ({act.photos.length})
                </span>
                {canPhotograph && act.status !== 'CANCELLED' && !isLockedQualityAct(act.status) && <CameraCapture busy={busy === 'photo'} onCapture={addPhoto} />}
              </div>
              {act.photos.length === 0 ? (
                <div className="text-xs text-slate-400">—</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {act.photos.map((ph) => (
                    <div key={ph.url} className="group relative">
                      <a href={ph.url} target="_blank" rel="noreferrer" title={`${ph.by} · ${fmtDateTime(ph.at)}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={ph.url} alt="" className="h-28 w-28 rounded-lg border border-slate-200 object-cover dark:border-dark-700" />
                      </a>
                      <div className="mt-0.5 w-28 truncate text-[10px] text-slate-400">
                        {ph.by} · {fmtDateTime(ph.at)}
                      </div>
                      {!isLockedQualityAct(act.status) && (ph.role.toUpperCase() === userRole.toUpperCase() || userRole.toUpperCase() === 'ADMIN') && (
                        <button
                          type="button"
                          onClick={() => call('photo-del', `/api/quality-acts/${act.id}/photos?url=${encodeURIComponent(ph.url)}`, { method: 'DELETE' }, t("Rasm o'chirildi", 'Фото удалено', 'Photo removed'))}
                          className="absolute right-1 top-1 hidden rounded-md bg-black/60 p-1 text-white group-hover:block"
                          title={t("O'chirish", 'Удалить', 'Delete')}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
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
