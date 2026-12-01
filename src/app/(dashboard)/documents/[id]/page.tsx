'use client'

import React, { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import QRCode from 'qrcode'
import { ArrowLeft, Printer, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { tr } from '@/lib/supplyI18n'

export default function SingleDocumentPage() {
  const params = useParams<{ id: string }>()
  const { lang } = useLanguage()
  const [doc, setDoc] = useState<any>(null)
  const [qrUrl, setQrUrl] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = params?.id
    if (!id) return
    fetch(`/api/documents/${encodeURIComponent(id)}`)
      .then(async (r) => {
        const j = await r.json()
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
        return j
      })
      .then(async (j) => {
        setDoc(j.doc)
        if (typeof window !== 'undefined') {
          const png = await QRCode.toDataURL(window.location.href, { width: 140, margin: 1 })
          setQrUrl(png)
        }
      })
      .catch((e) => setError(e.message))
  }, [params?.id])

  if (error) {
    return (
      <div className="max-w-2xl mx-auto p-6 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 text-sm flex items-center gap-2">
        <ShieldAlert size={18} />
        <span>{error}</span>
      </div>
    )
  }

  if (!doc) return <div className="p-8 text-center text-sm text-slate-500">Loading document...</div>

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/documents" className="text-xs flex items-center gap-1 text-slate-600 hover:text-indigo-600">
          <ArrowLeft size={14} /> {tr(lang, 'Hujjatlarga qaytish', 'Назад к документам', 'Back to Documents')}
        </Link>
        <div className="flex gap-2">
          <a
            href={`/api/documents/${encodeURIComponent(doc.id)}/pdf?lang=${lang}`}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-lg border text-xs"
          >
            PDF
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs flex items-center gap-1"
          >
            <Printer size={13} /> {tr(lang, 'Chop etish', 'Печать', 'Print')}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-850 p-6 space-y-5">
        <div className="flex justify-between items-start gap-4">
          <div className="space-y-1">
            <div className="text-xs uppercase text-indigo-600 font-bold">{doc.docType}</div>
            <h1 className="text-xl font-bold font-mono">{doc.docNumber}</h1>
            <div className="text-xs text-slate-500">
              {tr(lang, 'Sana:', 'Дата:', 'Date:')} <b>{doc.effectiveDate}</b> • Status: <b>{doc.status}</b>
            </div>
            <div className="text-xs text-slate-500">
              {tr(lang, 'Ta’minotchi:', 'Поставщик:', 'Supplier:')} <b>{doc.supplierName || '—'}</b> •{' '}
              {tr(lang, 'Ombor:', 'Склад:', 'Warehouse:')} <b>{doc.warehouseName || '—'}</b>
            </div>
            <div className="text-[11px] text-amber-600">
              {tr(
                lang,
                'QR kod hujjatni faqat tizim ruxsati bilan ochadi; QR mavjudligi avtomatik tasdiqni anglatmaydi.',
                'QR-код открывает документ только после авторизации; QR не заменяет утверждение.',
                'QR verifies record after login only; presence of QR does not imply approval.'
              )}
            </div>
          </div>
          {qrUrl && <img src={qrUrl} alt="Document QR" className="w-24 h-24 rounded-lg border" />}
        </div>

        <table className="w-full text-xs text-left border-t border-b">
          <thead className="bg-slate-50 dark:bg-dark-800 border-b">
            <tr>
              <th className="p-2">#</th>
              <th className="p-2">{tr(lang, 'Mahsulot (ID)', 'Продукт (ID)', 'Product (ID)')}</th>
              <th className="p-2">{tr(lang, 'Partiya', 'Партия', 'Batch')}</th>
              <th className="p-2 text-right">{tr(lang, 'Reja', 'План', 'Planned')}</th>
              <th className="p-2 text-right">{tr(lang, 'Haqiqiy', 'Факт', 'Actual')}</th>
              <th className="p-2 text-right">{tr(lang, 'Narx', 'Цена', 'Unit Price')}</th>
              <th className="p-2 text-right">{tr(lang, 'Summa', 'Сумма', 'Total')}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {doc.lines.map((l: any) => (
              <tr key={l.lineNo}>
                <td className="p-2 font-mono">{l.lineNo}</td>
                <td className="p-2">
                  {lang === 'ru' ? l.productNameRu : lang === 'en' ? l.productNameEn : l.productNameUz}{' '}
                  <span className="text-slate-400">(#{l.productId ?? '—'})</span>
                </td>
                <td className="p-2 font-mono">{l.batchNumber || '—'}</td>
                <td className="p-2 text-right font-mono">{l.plannedQuantity != null ? `${l.plannedQuantity} ${l.unit}` : '—'}</td>
                <td className="p-2 text-right font-mono font-bold">{l.actualQuantity} {l.unit}</td>
                <td className="p-2 text-right font-mono">{l.unitPrice != null ? l.unitPrice.toLocaleString() : '—'}</td>
                <td className="p-2 text-right font-mono font-semibold">{l.lineAmount != null ? l.lineAmount.toLocaleString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-between items-center text-xs pt-2">
          <div>
            <div>Created by: <b>{doc.createdByName}</b></div>
            <div>Approved by: <b>{doc.approvedByName || '—'}</b></div>
            <div>Posted by: <b>{doc.postedByName || '—'}</b></div>
          </div>
          <div className="text-base font-bold font-mono">
            {doc.totalAmount != null ? `${doc.totalAmount.toLocaleString()} ${doc.currency}` : '—'}
          </div>
        </div>
      </div>
    </div>
  )
}
