'use client'

/** All conditional-acceptance and rejection acts; the ones waiting for the user's signature first. */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { FileSignature, Loader2, RefreshCw } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { QUALITY_ACT_SIGNERS, canSignSlot } from '@/lib/qualityActs'
import QualityActWindow, { QUALITY_ACT_KIND_LABEL, QUALITY_ACT_STATUS, type QualityActData } from './QualityActWindow'

type Lang = 'uz' | 'ru' | 'en'

/** the lines of an act the user may sign now */
export function slotsToSign(act: QualityActData, role: string): string[] {
  if (act.status === 'CANCELLED' || act.missing.length) return []
  const commissionDone = QUALITY_ACT_SIGNERS.filter((s) => !s.approval).every((s) => act.signatures[s.slot])
  return QUALITY_ACT_SIGNERS.filter((s) => !act.signatures[s.slot] && canSignSlot(role, s.slot) && (!s.approval || commissionDone)).map((s) => s.slot)
}

export default function QualityActsContent({ userRole }: { userRole: string }) {
  const { lang } = useLanguage()
  const lng: Lang = lang === 'ru' || lang === 'en' ? lang : 'uz'
  const t = (uz: string, ru: string, en: string) => (lng === 'ru' ? ru : lng === 'en' ? en : uz)
  const [acts, setActs] = useState<QualityActData[]>([])
  const [loading, setLoading] = useState(true)
  const [kind, setKind] = useState<'' | 'CONDITIONAL' | 'REJECTION'>('')
  const [mine, setMine] = useState(false)
  const [withCancelled, setWithCancelled] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (kind) params.set('kind', kind)
      if (withCancelled) params.set('withCancelled', '1')
      const res = await fetch(`/api/quality-acts?${params}`, { cache: 'no-store' })
      const j = await res.json().catch(() => ({}))
      setActs(Array.isArray(j.acts) ? j.acts : [])
    } finally {
      setLoading(false)
    }
  }, [kind, withCancelled])
  useEffect(() => {
    load()
  }, [load])

  const waiting = useMemo(() => acts.filter((a) => slotsToSign(a, userRole).length > 0), [acts, userRole])
  const shown = mine ? waiting : acts
  const commission = QUALITY_ACT_SIGNERS.filter((s) => !s.approval)

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
            <FileSignature className="text-emerald-600" /> {t('Shartli qabul va rad etish aktlari', 'Акты условной приёмки и забраковки', 'Conditional acceptance & rejection acts')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t(
              "Kirim aktida «3 - Shartli» yoki «2 - Rad etilgan» tanlansa, akt o'zi tuziladi. Komissiya elektron imzo qo'yadi, direktor tasdiqlaydi.",
              'Акт создаётся сам, когда в акте входного контроля выбрано «3 — Условно» или «2 — Брак». Комиссия подписывает электронно, директор утверждает.',
              "An act is made when an incoming act is rated '3 - Conditional' or '2 - Rejected'. The commission signs electronically, the director approves."
            )}
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 self-start rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:bg-dark-800 dark:text-slate-200">
          <RefreshCw size={14} /> {t('Yangilash', 'Обновить', 'Refresh')}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([['', t('Hammasi', 'Все', 'All')], ['CONDITIONAL', QUALITY_ACT_KIND_LABEL.CONDITIONAL[lng]], ['REJECTION', QUALITY_ACT_KIND_LABEL.REJECTION[lng]]] as const).map(([k, label]) => (
          <button
            key={k || 'all'}
            type="button"
            onClick={() => setKind(k)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold ${kind === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-dark-900 dark:text-slate-300 dark:ring-dark-700'}`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setMine((v) => !v)}
          className={`rounded-xl px-3 py-1.5 text-xs font-bold ${mine ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-700 ring-1 ring-emerald-200 dark:bg-dark-900 dark:text-emerald-300 dark:ring-emerald-900'}`}
        >
          {t('Mening imzoyimni kutayotganlar', 'Ждут моей подписи', 'Waiting for my signature')} ({waiting.length})
        </button>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-500">
          <input type="checkbox" checked={withCancelled} onChange={(e) => setWithCancelled(e.target.checked)} />
          {t('Bekor qilinganlar ham', 'Включая отменённые', 'Include cancelled')}
        </label>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-dark-850">
            <tr>
              <th className="px-3 py-2.5">{t('Akt №', 'Акт №', 'Act #')}</th>
              <th className="px-3 py-2.5">{t('Sana', 'Дата', 'Date')}</th>
              <th className="px-3 py-2.5">{t('Turi', 'Вид', 'Type')}</th>
              <th className="px-3 py-2.5">{t('Mahsulot', 'Продукция', 'Product')}</th>
              <th className="px-3 py-2.5">{t('Partiya', 'Партия', 'Batch')}</th>
              <th className="px-3 py-2.5">{t("Ta'minotchi", 'Поставщик', 'Supplier')}</th>
              <th className="px-3 py-2.5 text-right">{t('Miqdor', 'Кол-во', 'Qty')}</th>
              <th className="px-3 py-2.5">{t('Imzolar', 'Подписи', 'Signatures')}</th>
              <th className="px-3 py-2.5">{t('Holat', 'Статус', 'Status')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="py-14 text-center">
                  <Loader2 className="mx-auto animate-spin text-emerald-600" />
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-14 text-center text-sm text-slate-400">
                  {mine ? t("Imzoingizni kutayotgan akt yo'q", 'Нет актов, ждущих вашей подписи', 'No acts wait for your signature') : t("Hozircha akt yo'q", 'Актов пока нет', 'No acts yet')}
                </td>
              </tr>
            ) : (
              shown.map((a) => {
                const signed = commission.filter((s) => a.signatures[s.slot]).length
                const toSign = slotsToSign(a, userRole).length > 0
                return (
                  <tr key={a.id} onClick={() => setOpen(a.id)} className="cursor-pointer border-t border-slate-100 hover:bg-emerald-50/50 dark:border-dark-800 dark:hover:bg-dark-850">
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                      {a.actNumber}
                      {toSign && <span className="ml-2 rounded bg-emerald-600 px-1.5 py-0.5 font-sans text-[10px] text-white">{t('imzolang', 'подпишите', 'sign')}</span>}
                    </td>
                    <td className="px-3 py-2.5">{a.actDate.split('-').reverse().join('.')}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${a.kind === 'REJECTION' ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                        {QUALITY_ACT_KIND_LABEL[a.kind][lng]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{a.snapshot.productName}</td>
                    <td className="px-3 py-2.5">{a.snapshot.batchNumber || '—'}</td>
                    <td className="px-3 py-2.5">{a.snapshot.supplierName}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{a.snapshot.quantity === null ? '—' : `${a.snapshot.quantity.toLocaleString('ru-RU')} ${a.snapshot.unit}`}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {signed}/{commission.length}
                      {a.signatures.director ? ` · ${t('direktor', 'директор', 'director')} ✓` : ''}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${QUALITY_ACT_STATUS[a.status]?.cls || ''}`}>{QUALITY_ACT_STATUS[a.status]?.[lng] || a.status}</span>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {open !== null && <QualityActWindow actId={open} userRole={userRole} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}
