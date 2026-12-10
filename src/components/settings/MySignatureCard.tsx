'use client'

/**
 * The person's own signature: uploaded once here (a photo or scan of the signature on white paper; the
 * paper is made transparent) and put on the quality acts they sign.
 */
import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2, PenLine, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'

export default function MySignatureCard() {
  const { formatDual } = useLanguage()
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/me/signature', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setUrl(j.signatureUrl || null))
      .catch(() => setUrl(null))
  }, [])

  const upload = async (file: File) => {
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/me/signature', { method: 'POST', body: form })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Xatolik')
      setUrl(j.signatureUrl)
      toast.success(formatDual('Imzo saqlandi', 'Подпись сохранена', 'Signature saved'))
    } catch (e: any) {
      toast.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await fetch('/api/me/signature', { method: 'DELETE' })
      setUrl(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-xs dark:border-emerald-900/60 dark:bg-dark-900">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) upload(f)
        }}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-full items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white sm:w-64 dark:border-dark-700">
          {url === undefined || busy ? (
            <Loader2 className="animate-spin text-slate-400" />
          ) : url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="max-h-20 max-w-[230px] object-contain" />
          ) : (
            <PenLine className="text-slate-300" size={28} />
          )}
        </div>
        <div className="flex-1 space-y-2">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">{formatDual('Mening imzoyim', 'Моя подпись', 'My signature')}</h3>
            <p className="text-xs text-slate-500">
              {formatDual(
                "Oq qog'ozga imzo qo'yib, suratga oling va yuklang. Rad etish va shartli qabul aktlarida shu imzo qo'yiladi.",
                'Распишитесь на белой бумаге, сфотографируйте и загрузите. Эта подпись ставится на акты забраковки и условной приёмки.',
                'Sign on white paper, take a photo and upload it. It is put on the rejection and conditional acts.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              <Upload size={14} /> {url ? formatDual('Almashtirish', 'Заменить', 'Replace') : formatDual('Imzoni yuklash', 'Загрузить подпись', 'Upload signature')}
            </button>
            {url && (
              <button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-600 dark:bg-dark-800 dark:text-slate-300">
                <Trash2 size={14} /> {formatDual("O'chirish", 'Удалить', 'Delete')}
              </button>
            )}
            {url && (
              <Link href="/quality-acts" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30">
                {formatDual('Aktlarga →', 'К актам →', 'To the acts →')}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
