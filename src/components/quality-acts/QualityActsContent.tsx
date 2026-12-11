'use client'

/**
 * The conditional-acceptance and rejection acts as one table. Quality control, the warehouse and
 * production each drag their own signature (uploaded in Settings) onto their cell of an act and press
 * «Tasdiqlash»: only then is the signature saved. Signed by all three, the act counts in the reports
 * and goes to the director, whose approval closes it for good. Photos: the camera button of a row.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, FileSignature, Loader2, PenLine, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { QUALITY_ACT_ROLES, QUALITY_ACT_SIGNERS, canSignSlot, isLockedQualityAct, slotOfRole } from '@/lib/qualityActs'
import CameraCapture from './CameraCapture'
import QualityActWindow, { QUALITY_ACT_KIND_LABEL, QUALITY_ACT_STATUS, type QualityActData } from './QualityActWindow'

type Lang = 'uz' | 'ru' | 'en'
type View = 'open' | 'signed' | 'all' | 'paper'

/** an act written on paper before the system had them (photos + the text copied from them) */
interface PaperAct {
  id: number
  kind: 'CONDITIONAL' | 'REJECTION'
  actNumber: string | null
  actDate: string
  productName: string
  supplier: string | null
  quantityText: string | null
  reason: string | null
  decision: string | null
  photos: { url: string; originalUrl: string }[]
}
const DRAG_TYPE = 'application/x-gp-signature'

const COMMISSION = QUALITY_ACT_SIGNERS.filter((s) => !s.approval)

/** the lines of an act the user may sign now: a department's until all three signed, then the director's */
export function slotsToSign(act: QualityActData, role: string): string[] {
  if (act.status === 'CANCELLED' || isLockedQualityAct(act.status) || act.missing.length) return []
  const commissionDone = COMMISSION.every((s) => act.signatures[s.slot])
  return QUALITY_ACT_SIGNERS.filter((s) => !act.signatures[s.slot] && canSignSlot(role, s.slot) && (s.approval ? commissionDone : true)).map((s) => s.slot)
}

const fmtDate = (d: string) => d.split('-').reverse().join('.')
const fmtTime = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function QualityActsContent({ userRole }: { userRole: string }) {
  const { lang } = useLanguage()
  const lng: Lang = lang === 'ru' || lang === 'en' ? lang : 'uz'
  const t = (uz: string, ru: string, en: string) => (lng === 'ru' ? ru : lng === 'en' ? en : uz)
  const mySlot = slotOfRole(userRole)

  const [acts, setActs] = useState<QualityActData[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>('open')
  const [kind, setKind] = useState<'' | 'CONDITIONAL' | 'REJECTION'>('')
  const [open, setOpen] = useState<number | null>(null)
  const [signature, setSignature] = useState<string | null | undefined>(undefined)
  /** acts the signature was dropped on, not yet confirmed (nothing is saved before «Tasdiqlash») */
  const [placed, setPlaced] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState<Set<number>>(new Set())
  const [dragging, setDragging] = useState(false)
  const [photoBusy, setPhotoBusy] = useState<number | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const canPhotograph = userRole === 'ADMIN' || QUALITY_ACT_ROLES.includes(userRole)
  const [paper, setPaper] = useState<PaperAct[] | null>(null)
  const [paperYear, setPaperYear] = useState('')
  useEffect(() => {
    if (paper) return
    fetch('/api/quality-acts/paper', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        const list: PaperAct[] = j.acts || []
        setPaper(list)
        if (list.length) setPaperYear(list[0].actDate.slice(0, 4))
      })
      .catch(() => setPaper([]))
  }, [paper])
  const paperYears = useMemo(() => [...new Set((paper || []).map((p) => p.actDate.slice(0, 4)))], [paper])
  const paperShown = useMemo(() => (paper || []).filter((p) => (!paperYear || p.actDate.startsWith(paperYear)) && (!kind || p.kind === kind)), [paper, paperYear, kind])

  const addPhoto = async (id: number, file: File) => {
    setPhotoBusy(id)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`/api/quality-acts/${id}/photos`, { method: 'POST', body: form })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      setActs((list) => list.map((a) => (a.id === id ? j.act : a)))
      toast.success(t('Rasm saqlandi', 'Фото сохранено', 'Photo saved'))
    } catch (e: any) {
      toast.error(e?.message || 'Xatolik')
    } finally {
      setPhotoBusy(null)
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/quality-acts', { cache: 'no-store' })
      const j = await res.json().catch(() => ({}))
      setActs(Array.isArray(j.acts) ? j.acts : [])
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!mySlot) return
    fetch('/api/me/signature', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setSignature(j.signatureUrl || null))
      .catch(() => setSignature(null))
  }, [mySlot])

  const counts = useMemo(
    () => ({
      open: acts.filter((a) => !isLockedQualityAct(a.status)).length,
      signed: acts.filter((a) => isLockedQualityAct(a.status)).length,
      all: acts.length,
      mine: acts.filter((a) => slotsToSign(a, userRole).length > 0).length,
    }),
    [acts, userRole]
  )
  const shown = useMemo(() => {
    const list = acts.filter((a) => (!kind || a.kind === kind) && (view === 'all' || (view === 'signed') === isLockedQualityAct(a.status)))
    // waiting for my signature first
    const mine = (a: QualityActData) => (slotsToSign(a, userRole).length > 0 ? 0 : 1)
    return [...list].sort((a, b) => mine(a) - mine(b) || b.actDate.localeCompare(a.actDate) || b.id - a.id)
  }, [acts, kind, view, userRole])

  const place = (id: number) => {
    if (!signature) return toast.error(t('Avval Sozlamalarda imzoingizni yuklang', 'Сначала загрузите подпись в Настройках', 'Upload your signature in Settings first'))
    setPlaced((p) => new Set(p).add(id))
  }
  const unplace = (id: number) =>
    setPlaced((p) => {
      const n = new Set(p)
      n.delete(id)
      return n
    })

  const confirm = async (ids: number[]) => {
    if (!mySlot || !ids.length) return
    setBusy((b) => new Set([...b, ...ids]))
    let ok = 0
    for (const id of ids) {
      try {
        const res = await fetch(`/api/quality-acts/${id}/sign`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slot: mySlot }) })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(j.error || 'Xatolik')
        setActs((list) => list.map((a) => (a.id === id ? j.act : a)))
        unplace(id)
        ok++
      } catch (e: any) {
        toast.error(e?.message || 'Xatolik')
      }
    }
    setBusy((b) => new Set([...b].filter((x) => !ids.includes(x))))
    if (ok) toast.success(ok === 1 ? t('Tasdiqlandi', 'Подписано', 'Confirmed') : `${ok} ${t('ta akt tasdiqlandi', 'актов подписано', 'acts confirmed')}`)
  }

  const sigCell = (a: QualityActData, slot: string) => {
    const sig = a.signatures[slot]
    if (sig)
      return (
        <div className="flex flex-col items-center gap-0.5" title={`${sig.userName} · ${fmtTime(sig.signedAt)}`}>
          {sig.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={sig.imageUrl} alt={sig.userName} className="h-9 max-w-[120px] object-contain dark:invert" draggable={false} />
          ) : (
            <Check size={18} className="text-emerald-600" />
          )}
          <span className="text-[10px] text-slate-400">{fmtTime(sig.signedAt)}</span>
        </div>
      )
    const mine = slot === mySlot && slotsToSign(a, userRole).includes(slot)
    if (mine && placed.has(a.id))
      return (
        <div className="flex flex-col items-center gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={signature || ''} alt="" className="h-9 max-w-[120px] object-contain opacity-80 dark:invert" draggable={false} />
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={busy.has(a.id)}
              onClick={() => confirm([a.id])}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {busy.has(a.id) ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} {t('Tasdiqlash', 'Подтвердить', 'Confirm')}
            </button>
            <button type="button" disabled={busy.has(a.id)} onClick={() => unplace(a.id)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-dark-800" title={t('Olib tashlash', 'Убрать', 'Remove')}>
              <X size={13} />
            </button>
          </div>
        </div>
      )
    if (mine)
      return (
        <button
          type="button"
          onClick={() => place(a.id)}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault()
          }}
          onDrop={(e) => {
            e.preventDefault()
            if (e.dataTransfer.types.includes(DRAG_TYPE)) place(a.id)
          }}
          className={`flex h-12 w-full min-w-[110px] items-center justify-center gap-1 rounded-lg border-2 border-dashed text-[11px] font-bold transition-colors ${
            dragging ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/30'
          }`}
        >
          <PenLine size={13} /> {t('Imzo', 'Подпись', 'Sign')}
        </button>
      )
    if (a.missing.length && !isLockedQualityAct(a.status)) return <span className="text-[11px] text-slate-400">{t("matn yo'q", 'нет текста', 'no text')}</span>
    return <span className="text-slate-300 dark:text-slate-600">—</span>
  }

  const placedIds = [...placed].filter((id) => acts.some((a) => a.id === id && slotsToSign(a, userRole).includes(mySlot || '')))
  const tab = (v: View, label: string, n: number) => (
    <button
      key={v}
      type="button"
      onClick={() => setView(v)}
      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${view === v ? 'bg-white text-slate-900 shadow-sm dark:bg-dark-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}
    >
      {label} <span className="ml-0.5 text-slate-400">{n}</span>
    </button>
  )

  return (
    <div className="space-y-4 animate-enter">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40">
            <FileSignature size={22} />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-white">{t('Rad etish va shartli qabul aktlari', 'Акты забраковки и условной приёмки', 'Rejection & conditional acts')}</h1>
            {mySlot && counts.mine > 0 && (
              <p className="text-xs font-bold text-amber-600">
                {counts.mine} {t('ta akt imzoingizni kutmoqda', 'актов ждут вашей подписи', 'acts wait for your signature')}
              </p>
            )}
          </div>
        </div>

        {mySlot && (
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 dark:border-dark-750 dark:bg-dark-900">
            {signature ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signature}
                  alt={t('Mening imzoyim', 'Моя подпись', 'My signature')}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, '1')
                    e.dataTransfer.effectAllowed = 'copy'
                    setDragging(true)
                  }}
                  onDragEnd={() => setDragging(false)}
                  className="h-12 max-w-[160px] cursor-grab rounded-lg bg-white object-contain p-1 ring-1 ring-slate-200 active:cursor-grabbing dark:ring-dark-700"
                />
                <div className="text-[11px] leading-tight text-slate-500">
                  <div className="font-bold text-slate-700 dark:text-slate-200">{t('Mening imzoyim', 'Моя подпись', 'My signature')}</div>
                  <div>{t('Katakka torting yoki katakni bosing', 'Перетащите в ячейку или нажмите на неё', 'Drag onto a cell or tap it')}</div>
                  <Link href="/settings" className="text-emerald-600 hover:underline">
                    {t("o'zgartirish", 'изменить', 'change')}
                  </Link>
                </div>
              </>
            ) : signature === null ? (
              <div className="text-xs">
                <div className="font-bold text-amber-700 dark:text-amber-400">{t('Imzo yuklanmagan', 'Подпись не загружена', 'No signature uploaded')}</div>
                <Link href="/settings" className="font-bold text-emerald-600 hover:underline">
                  {t('Sozlamalarda yuklash →', 'Загрузить в Настройках →', 'Upload in Settings →')}
                </Link>
              </div>
            ) : (
              <Loader2 size={16} className="animate-spin text-slate-400" />
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-dark-850">
          {tab('open', t('Imzolanmoqda', 'На подписи', 'Signing'), counts.open)}
          {tab('signed', t('Tasdiqlangan', 'Подписаны', 'Signed'), counts.signed)}
          {tab('all', t('Hammasi', 'Все', 'All'), counts.all)}
          {tab('paper', t("Qog'oz aktlar", 'Бумажные акты', 'Paper acts'), paper ? paper.length : 0)}
        </div>
        <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-dark-850">
          {(
            [
              ['', t('Barcha turlar', 'Все виды', 'All kinds')],
              ['REJECTION', QUALITY_ACT_KIND_LABEL.REJECTION[lng]],
              ['CONDITIONAL', QUALITY_ACT_KIND_LABEL.CONDITIONAL[lng]],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k || 'all'}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${kind === k ? 'bg-white text-slate-900 shadow-sm dark:bg-dark-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {view === 'paper' && paperYears.length > 1 && (
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-dark-850">
            {paperYears.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setPaperYear(y)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${paperYear === y ? 'bg-white text-slate-900 shadow-sm dark:bg-dark-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}
              >
                {y}
              </button>
            ))}
          </div>
        )}
        <button type="button" onClick={load} title={t('Yangilash', 'Обновить', 'Refresh')} className="ml-auto rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-dark-800">
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {view === 'paper' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:bg-dark-850">
              <tr>
                <th className="px-3 py-2.5">{t('Akt', 'Акт', 'Act')}</th>
                <th className="px-3 py-2.5">{t('Sana', 'Дата', 'Date')}</th>
                <th className="px-3 py-2.5">{t('Turi', 'Вид', 'Kind')}</th>
                <th className="px-3 py-2.5">{t('Mahsulot', 'Продукт', 'Product')}</th>
                <th className="px-3 py-2.5">{t("Ta'minotchi", 'Поставщик', 'Supplier')}</th>
                <th className="px-3 py-2.5">{t('Miqdor', 'Кол-во', 'Qty')}</th>
                <th className="px-3 py-2.5">{t('Sabab', 'Причина', 'Reason')}</th>
                <th className="px-3 py-2.5">{t('Qaror', 'Решение', 'Decision')}</th>
                <th className="px-3 py-2.5">{t('Rasm', 'Фото', 'Photo')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
              {paper === null ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <Loader2 className="mx-auto animate-spin text-emerald-600" />
                  </td>
                </tr>
              ) : paperShown.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center text-sm text-slate-400">
                    {t("Akt yo'q", 'Актов нет', 'No acts')}
                  </td>
                </tr>
              ) : (
                paperShown.map((p) => (
                  <tr key={p.id} className="align-top hover:bg-slate-50 dark:hover:bg-dark-850">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-bold text-slate-900 dark:text-white">{p.actNumber ? `№ ${p.actNumber}` : '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{fmtDate(p.actDate)}</td>
                    <td className="px-3 py-2.5">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${p.kind === 'REJECTION' ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                        {QUALITY_ACT_KIND_LABEL[p.kind][lng]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100">{p.productName}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">{p.supplier || '—'}</td>
                    <td className="max-w-[170px] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">{p.quantityText || '—'}</td>
                    <td className="max-w-[260px] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">{p.reason || '—'}</td>
                    <td className="max-w-[220px] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">{p.decision || '—'}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        {p.photos.map((ph) => (
                          <button key={ph.url} type="button" onClick={() => setPreview(ph.url)}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={ph.url} alt="" className="h-10 w-10 rounded-lg border border-slate-200 object-cover hover:ring-2 hover:ring-emerald-400 dark:border-dark-700" />
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
        <table className="w-full min-w-[1280px] text-sm">
          <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:bg-dark-850">
            <tr>
              <th className="px-3 py-2.5">{t('Akt', 'Акт', 'Act')}</th>
              <th className="px-3 py-2.5">{t('Sana', 'Дата', 'Date')}</th>
              <th className="px-3 py-2.5">{t('Turi', 'Вид', 'Kind')}</th>
              <th className="px-3 py-2.5">{t('Mahsulot', 'Продукт', 'Product')}</th>
              <th className="px-3 py-2.5">{t("Ta'minotchi", 'Поставщик', 'Supplier')}</th>
              <th className="px-3 py-2.5 text-right">{t('Miqdor', 'Кол-во', 'Qty')}</th>
              <th className="px-3 py-2.5">{t('Sabab', 'Причина', 'Reason')}</th>
              <th className="px-3 py-2.5">{t('Rasm', 'Фото', 'Photo')}</th>
              {QUALITY_ACT_SIGNERS.map((s) => (
                <th key={s.slot} className={`px-2 py-2.5 text-center ${s.slot === mySlot ? 'text-emerald-700 dark:text-emerald-400' : ''} ${s.approval ? 'border-l border-slate-200 dark:border-dark-750' : ''}`}>
                  {s.label[lng]}
                </th>
              ))}
              <th className="px-3 py-2.5">{t('Holat', 'Статус', 'Status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-800">
            {loading && acts.length === 0 ? (
              <tr>
                <td colSpan={9 + QUALITY_ACT_SIGNERS.length} className="py-14 text-center">
                  <Loader2 className="mx-auto animate-spin text-emerald-600" />
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={9 + QUALITY_ACT_SIGNERS.length} className="py-14 text-center text-sm text-slate-400">
                  {t("Akt yo'q", 'Актов нет', 'No acts')}
                </td>
              </tr>
            ) : (
              shown.map((a) => {
                const signedCount = COMMISSION.filter((s) => a.signatures[s.slot]).length
                const waitsMe = slotsToSign(a, userRole).length > 0
                return (
                  <tr key={a.id} onClick={() => setOpen(a.id)} className={`cursor-pointer align-middle hover:bg-slate-50 dark:hover:bg-dark-850 ${waitsMe ? 'bg-emerald-50/40 dark:bg-emerald-950/10' : ''}`}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-bold text-slate-900 dark:text-white">{a.actNumber}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{fmtDate(a.actDate)}</td>
                    <td className="px-3 py-2.5">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${a.kind === 'REJECTION' ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                        {QUALITY_ACT_KIND_LABEL[a.kind][lng]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100">{a.snapshot.productName}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">{a.snapshot.supplierName}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs">{a.snapshot.quantity === null ? '—' : `${a.snapshot.quantity.toLocaleString('ru-RU')} ${a.snapshot.unit}`}</td>
                    <td className="max-w-[220px] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      <span className="line-clamp-2" title={a.findings || ''}>
                        {a.findings || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        {(a.photos || []).slice(0, 3).map((ph) => (
                          <button key={ph.url} type="button" onClick={() => setPreview(ph.url)} title={ph.by}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={ph.url} alt="" className="h-9 w-9 rounded-lg border border-slate-200 object-cover hover:ring-2 hover:ring-emerald-400 dark:border-dark-700" />
                          </button>
                        ))}
                        {(a.photos || []).length > 3 && <span className="text-[10px] font-bold text-slate-400">+{a.photos.length - 3}</span>}
                        {canPhotograph && a.status !== 'CANCELLED' && !isLockedQualityAct(a.status) && (
                          <CameraCapture compact busy={photoBusy === a.id} onCapture={(f) => addPhoto(a.id, f)} />
                        )}
                      </div>
                    </td>
                    {QUALITY_ACT_SIGNERS.map((s) => (
                      <td key={s.slot} className={`px-2 py-2 text-center ${s.approval ? 'border-l border-slate-100 dark:border-dark-800' : ''}`} onClick={(e) => e.stopPropagation()}>
                        {a.status === 'CANCELLED' ? <span className="text-slate-300">—</span> : sigCell(a, s.slot)}
                      </td>
                    ))}
                    <td className="px-3 py-2.5">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${QUALITY_ACT_STATUS[a.status]?.cls || ''}`}>
                        {QUALITY_ACT_STATUS[a.status]?.[lng] || a.status}
                        {(a.status === 'DRAFT' || a.status === 'SIGNING') ? ` ${signedCount}/${COMMISSION.length}` : ''}
                      </span>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      {placedIds.length > 1 && (
        <div className="sticky bottom-20 z-20 mx-auto flex w-fit items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl md:bottom-4 dark:bg-white dark:text-slate-900">
          <span className="font-semibold">
            {placedIds.length} {t('ta aktga imzo qo‘yildi', 'актов с подписью', 'acts with your signature')}
          </span>
          <button type="button" onClick={() => confirm(placedIds)} className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-400">
            <Check size={14} /> {t('Hammasini tasdiqlash', 'Подтвердить все', 'Confirm all')}
          </button>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/80 p-4" onClick={() => setPreview(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="max-h-[90vh] max-w-full rounded-xl object-contain" />
        </div>
      )}

      {open !== null && <QualityActWindow actId={open} userRole={userRole} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}
