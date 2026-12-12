'use client'

/** A cell of the issues table filled from documents: read-only, shows the sum and opens the documents. */
import React, { useEffect, useState } from 'react'
import { FileText, Loader2 } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { kitchenFieldOf, materialName } from '@/lib/chainControl'
import ChainModal from './ChainModal'
import { NOTE_RED, api, sideName, type ChainDoc } from './chainClient'
import { DocumentList } from './WarehouseIssuePanel'

export default function ChainDocsCell({ value, count, onOpen }: { value: unknown; count: number; onOpen: () => void }) {
  const { formatDual } = useLanguage()
  return (
    <td className="border-r border-amber-200/80 bg-emerald-50/60 p-1 dark:bg-emerald-950/20">
      <button
        type="button"
        onClick={onOpen}
        disabled={!count}
        title={formatDual("Hujjatlardan avtomatik hisoblanadi, qo'lda yozilmaydi", 'Считается по документам, вручную не вводится')}
        className="flex w-full min-w-[70px] flex-col items-end rounded px-1.5 py-1 text-right enabled:hover:bg-emerald-100 dark:enabled:hover:bg-emerald-900/30"
      >
        <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">{value === undefined || value === null || value === '' ? '0' : String(value)}</span>
        <span className="flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
          <FileText size={9} /> {count} {formatDual('hujjat', 'док.')}
        </span>
      </button>
    </td>
  )
}

export function ChainDocsModal({ date, field, receiver, onClose }: { date: string; field: string; receiver: 'PRODUCTION' | 'KITCHEN'; onClose: () => void }) {
  const { formatDual, lang } = useLanguage()
  const [docs, setDocs] = useState<ChainDoc[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let off = false
    api<ChainDoc[]>(`/api/transfers?date=${date}&targetLocation=${receiver === 'KITCHEN' ? 'OSHXONA' : 'SEX'}`)
      .then((all) => !off && setDocs(all.filter((d) => d.expenseField && (receiver === 'KITCHEN' ? kitchenFieldOf(d.expenseField) : d.expenseField) === field)))
      .catch((e) => !off && setError(e.message))
    return () => {
      off = true
    }
  }, [date, field, receiver])
  return (
    <ChainModal title={`${materialName(field, field, lang === 'ru')} · ${sideName(receiver, formatDual)} · ${date}`} onClose={onClose}>
      {error ? <div className={NOTE_RED}>{error}</div> : !docs ? <Loader2 className="mx-auto animate-spin text-slate-400" /> : <DocumentList docs={docs} />}
    </ChainModal>
  )
}
