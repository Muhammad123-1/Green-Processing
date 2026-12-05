'use client'

import React, { useEffect } from 'react'
import { BrakerageJournal } from '@/components/degustatsiya/journal/journals'
import { useLanguage } from '@/components/providers/LanguageProvider'

export interface Props {
  isOpen?: boolean
  onClose?: () => void
  isFullPage?: boolean
}

/** Kitchen brakerage journal: a full page (Degustatsiya) or a window over the Kitchen page. */
export function BrakerageJournalModal({ isOpen = true, onClose, isFullPage = false }: Props) {
  const { formatDual } = useLanguage()
  useEffect(() => {
    if (isFullPage || !isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isFullPage, isOpen, onClose])

  if (isFullPage) return <BrakerageJournal />
  if (!isOpen) return null
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/50 overflow-y-auto">
      <div className="min-h-full p-4 sm:p-8">
        <div className="max-w-5xl mx-auto bg-slate-50 dark:bg-slate-950 rounded-xl p-5 sm:p-8">
          <div className="flex justify-end mb-2 no-print">
            <button
              type="button"
              onClick={onClose}
              className="min-h-12 px-5 rounded-lg border-2 border-slate-300 bg-white text-lg font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer dark:bg-slate-900 dark:text-slate-100 dark:border-slate-600"
            >
              {formatDual('Yopish', 'Закрыть', 'Close')}
            </button>
          </div>
          <BrakerageJournal />
        </div>
      </div>
    </div>
  )
}

export default BrakerageJournalModal
