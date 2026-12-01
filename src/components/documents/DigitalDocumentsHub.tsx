'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Send,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { tr } from '@/lib/supplyI18n'

const DOC_TYPES = [
  'PURCHASE_REQUEST',
  'PURCHASE_ORDER',
  'INCOMING_WAYBILL',
  'RECEIVING_ACT',
  'OUTGOING_WAYBILL',
  'WAREHOUSE_TRANSFER',
  'PRODUCTION_REPORT',
  'DEFECT_ACT',
  'WASTE_ACT',
  'STOCKTAKE_ACT',
  'RETURN_DOCUMENT',
] as const

export default function DigitalDocumentsHub() {
  const { lang } = useLanguage()
  const [docs, setDocs] = useState<any[]>([])
  const [pos, setPos] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [docTypeFilter, setDocTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [q, setQ] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [auditDoc, setAuditDoc] = useState<any>(null)

  const [form, setForm] = useState({
    docType: 'INCOMING_WAYBILL',
    fromPoId: '',
    productId: '',
    actualQuantity: '',
    unitPrice: '',
    batchNumber: '',
    reason: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [dRes, poRes, pRes] = await Promise.all([
        fetch(`/api/documents?docType=${docTypeFilter}&status=${statusFilter}&q=${encodeURIComponent(q)}`),
        fetch('/api/supply/orders'),
        fetch('/api/products'),
      ])
      const dJson = await dRes.json()
      const poJson = poRes.ok ? await poRes.json() : { items: [] }
      const pJson = pRes.ok ? await pRes.json() : []
      if (!dRes.ok) throw new Error(dJson.error || 'Failed to load documents')
      setDocs(dJson.items || [])
      setPos(poJson.items || [])
      setProducts(Array.isArray(pJson) ? pJson : pJson.products || [])
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [docTypeFilter, statusFilter, q])

  useEffect(() => {
    load()
  }, [load])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload: any = {
        docType: form.docType,
        reason: form.reason || undefined,
      }
      if (form.fromPoId) {
        payload.fromPoId = Number(form.fromPoId)
      } else {
        payload.lines = [
          {
            productId: Number(form.productId),
            actualQuantity: Number(form.actualQuantity),
            unitPrice: form.unitPrice ? Number(form.unitPrice) : null,
            batchNumber: form.batchNumber || null,
          },
        ]
      }
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      toast.success(`${json.doc.docNumber} yaratildi`)
      setShowCreate(false)
      load()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  const handleTransition = async (doc: any, action: 'SUBMIT' | 'APPROVE' | 'POST' | 'REJECT' | 'CANCEL' | 'REVERSE') => {
    let reason: string | undefined
    if (action === 'REVERSE') {
      const ans = window.prompt(tr(lang, 'Storno / bekor qilish sababini kiriting:', 'Причина сторно:', 'Reversal reason:'))
      if (!ans) return
      reason = ans
    }
    try {
      const res = await fetch('/api/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: doc.id, action, expectedVersion: doc.version, reason }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Error')
      toast.success(`${doc.docNumber}: ${json.doc.status}`)
      load()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText size={20} className="text-indigo-500" />
              {tr(lang, 'Elektron Hujjatlar va Nakladnoylar Markazi', 'Центр электронных документов и накладных', 'Digital Documents & Electronic Waybills')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(
                lang,
                'DRAFT → SUBMITTED → APPROVED → POSTED • Tasdiqlangan va posting qilingan hujjatlar o‘chirilmaydi (faqat REVERSE)',
                'DRAFT → SUBMITTED → APPROVED → POSTED • Проведённые документы неизменяемы (только REVERSE)',
                'DRAFT → SUBMITTED → APPROVED → POSTED • Immutable once posted (audit-trailed REVERSE only)'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-indigo-700"
          >
            <Plus size={14} />
            {tr(lang, 'Yangi hujjat / Nakladnoy', 'Новый документ / Накладная', 'New Document / Waybill')}
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr(lang, 'Hujjat raqami, mahsulot, partiya...', 'Поиск по №, продукту...', 'Search doc #, product, batch...')}
            className="rounded-xl border border-slate-200 dark:border-dark-600 bg-slate-50 dark:bg-dark-900 px-3 py-2 min-w-[220px]"
          />
          <select value={docTypeFilter} onChange={(e) => setDocTypeFilter(e.target.value)} className="rounded-xl border px-3 py-2 dark:bg-dark-900">
            <option value="ALL">{tr(lang, 'Barcha hujjat turlari', 'Все типы', 'All Types')}</option>
            {DOC_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border px-3 py-2 dark:bg-dark-900">
            <option value="ALL">{tr(lang, 'Barcha statuslar', 'Все статусы', 'All Statuses')}</option>
            {['DRAFT', 'SUBMITTED', 'APPROVED', 'POSTED', 'REJECTED', 'CANCELLED', 'REVERSED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850">
        {loading ? (
          <div className="p-10 flex justify-center text-xs text-slate-500 gap-2">
            <Loader2 size={16} className="animate-spin" /> Loading...
          </div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-dark-800 border-b border-slate-200 dark:border-dark-700">
              <tr>
                <th className="p-3">{tr(lang, 'Hujjat №', '№ Документа', 'Doc #')}</th>
                <th className="p-3">{tr(lang, 'Turi / Sana', 'Тип / Дата', 'Type / Date')}</th>
                <th className="p-3">{tr(lang, 'Ta’minotchi / Ombor', 'Контрагент / Склад', 'Supplier / Warehouse')}</th>
                <th className="p-3">{tr(lang, 'Qatorlar', 'Строки', 'Lines')}</th>
                <th className="p-3">{tr(lang, 'Status', 'Статус', 'Status')}</th>
                <th className="p-3">{tr(lang, 'Amallar / PDF / QR', 'Действия / PDF / QR', 'Actions / PDF / QR')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-700">
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    {tr(lang, 'Elektron hujjatlar hali yaratilmagan', 'Электронных документов пока нет', 'No digital documents created yet')}
                  </td>
                </tr>
              ) : (
                docs.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3 font-mono font-semibold">
                      <Link href={`/documents/${encodeURIComponent(d.id)}`} className="text-indigo-600 hover:underline flex items-center gap-1">
                        {d.docNumber} <ExternalLink size={11} />
                      </Link>
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{d.docType}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{d.effectiveDate}</div>
                    </td>
                    <td className="p-3">
                      <div>{d.supplierName || '—'}</div>
                      <div className="text-[11px] text-slate-400">{d.warehouseName || '—'}</div>
                    </td>
                    <td className="p-3 space-y-0.5">
                      {d.lines.map((l: any) => (
                        <div key={l.lineNo}>
                          {lang === 'ru' ? l.productNameRu : lang === 'en' ? l.productNameEn : l.productNameUz} (#{l.productId ?? '—'}):{' '}
                          <b className="font-mono">{l.actualQuantity} {l.unit}</b>
                        </div>
                      ))}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        d.status === 'POSTED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : d.status === 'REVERSED' || d.status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-100 text-slate-700 dark:bg-dark-700 dark:text-slate-300'
                      }`}>
                        {d.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {d.status === 'DRAFT' && (
                          <button type="button" onClick={() => handleTransition(d, 'SUBMIT')} className="px-2 py-1 rounded bg-blue-600 text-white text-[11px]">
                            Submit
                          </button>
                        )}
                        {(d.status === 'DRAFT' || d.status === 'SUBMITTED') && (
                          <button type="button" onClick={() => handleTransition(d, 'APPROVE')} className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px]">
                            Approve
                          </button>
                        )}
                        {d.status === 'APPROVED' && (
                          <button type="button" onClick={() => handleTransition(d, 'POST')} className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px]">
                            Post
                          </button>
                        )}
                        {d.status === 'POSTED' && (
                          <button type="button" onClick={() => handleTransition(d, 'REVERSE')} className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] flex items-center gap-1">
                            <RotateCcw size={11} /> Reverse
                          </button>
                        )}
                        <a
                          href={`/api/documents/${encodeURIComponent(d.id)}/pdf?lang=${lang}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded border hover:bg-slate-100 dark:hover:bg-dark-700"
                          title="PDF"
                        >
                          <Printer size={13} />
                        </a>
                        <Link
                          href={`/documents/${encodeURIComponent(d.id)}`}
                          className="p-1.5 rounded border hover:bg-slate-100 dark:hover:bg-dark-700"
                          title="QR & Details"
                        >
                          <QrCode size={13} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setAuditDoc(d)}
                          className="p-1.5 rounded border hover:bg-slate-100 dark:hover:bg-dark-700"
                          title="Audit Trail"
                        >
                          <History size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white dark:bg-dark-850 rounded-2xl p-5 max-w-md w-full space-y-3 border border-slate-200 dark:border-dark-700 text-xs">
            <h3 className="font-bold text-sm">{tr(lang, 'Yangi Elektron Hujjat', 'Новый электронный документ', 'Create Digital Document')}</h3>
            <select value={form.docType} onChange={(e) => setForm((p) => ({ ...p, docType: e.target.value }))} className="w-full rounded-lg border px-2.5 py-2 dark:bg-dark-900">
              {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            {form.docType === 'INCOMING_WAYBILL' && (
              <div>
                <label className="block text-slate-500 mb-1">{tr(lang, 'PO dan avtomatik to‘ldirish (ixtiyoriy)', 'Автозаполнение из PO', 'Auto-fill from PO (optional)')}</label>
                <select value={form.fromPoId} onChange={(e) => setForm((p) => ({ ...p, fromPoId: e.target.value }))} className="w-full rounded-lg border px-2.5 py-2 dark:bg-dark-900">
                  <option value="">— Qo‘lda qator kiritish —</option>
                  {pos.filter((p) => p.status !== 'CANCELLED').map((p) => (
                    <option key={p.id} value={p.id}>{p.poNumber} • {p.supplierName}</option>
                  ))}
                </select>
              </div>
            )}
            {!form.fromPoId && (
              <>
                <select required value={form.productId} onChange={(e) => setForm((p) => ({ ...p, productId: e.target.value }))} className="w-full rounded-lg border px-2.5 py-2 dark:bg-dark-900">
                  <option value="">{tr(lang, 'Mahsulotni tanlang', 'Выберите продукт', 'Select Product')}</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.nameUz || p.name} (#{p.id}, {p.unit})</option>)}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" step="0.01" required placeholder="Qty" value={form.actualQuantity} onChange={(e) => setForm((p) => ({ ...p, actualQuantity: e.target.value }))} className="rounded-lg border px-2 py-1.5 dark:bg-dark-900" />
                  <input type="number" step="0.01" placeholder="Price" value={form.unitPrice} onChange={(e) => setForm((p) => ({ ...p, unitPrice: e.target.value }))} className="rounded-lg border px-2 py-1.5 dark:bg-dark-900" />
                  <input type="text" placeholder="Batch #" value={form.batchNumber} onChange={(e) => setForm((p) => ({ ...p, batchNumber: e.target.value }))} className="rounded-lg border px-2 py-1.5 dark:bg-dark-900" />
                </div>
              </>
            )}
            <input type="text" placeholder={tr(lang, 'Sabab / izoh', 'Основание', 'Reason')} value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} className="w-full rounded-lg border px-2.5 py-2 dark:bg-dark-900" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border">{tr(lang, 'Bekor', 'Отмена', 'Cancel')}</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-medium">{tr(lang, 'Yaratish', 'Создать', 'Create Draft')}</button>
            </div>
          </form>
        </div>
      )}

      {auditDoc && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-dark-850 rounded-2xl p-5 max-w-lg w-full space-y-3 border text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Audit Trail: {auditDoc.docNumber}</h3>
              <button type="button" onClick={() => setAuditDoc(null)}><X size={16} /></button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {(auditDoc.auditHistory || []).map((a: any, i: number) => (
                <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700">
                  <div className="font-semibold">{a.action}: {a.previousStatus || '—'} → {a.newStatus}</div>
                  <div className="text-[11px] text-slate-500">{a.actorName} • {a.timestamp}</div>
                  {a.reason && <div className="text-[11px] mt-0.5">{a.reason}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
