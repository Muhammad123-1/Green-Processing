'use client'

/** The person's own PIN: on a shared tablet it shows who exactly confirmed. Never shown again once saved. */
import React, { useEffect, useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/components/providers/LanguageProvider'
import { BTN, INPUT, api } from '@/components/chain/chainClient'

export default function MyPinCard() {
  const { formatDual } = useLanguage()
  const [hasPin, setHasPin] = useState<boolean | null>(null)
  const [pin, setPin] = useState('')
  const [current, setCurrent] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api<{ hasPin: boolean }>('/api/me/pin')
      .then((r) => setHasPin(r.hasPin))
      .catch(() => {})
  }, [])
  if (hasPin == null) return null

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/api/me/pin', { pin, currentPin: hasPin ? current : null })
      setHasPin(true)
      setPin('')
      setCurrent('')
      toast.success(formatDual('PIN saqlandi', 'PIN сохранён', 'PIN saved'))
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }
  const field = (value: string, set: (v: string) => void, label: string) => (
    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} placeholder={label} aria-label={label} className={`${INPUT} !w-40`} />
  )
  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-dark-700 dark:bg-dark-900">
      <div className="min-w-[220px] flex-1">
        <h3 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <KeyRound size={17} className="text-emerald-600" /> {formatDual('Mening PIN kodim', 'Мой PIN-код', 'My PIN')}
        </h3>
        <p className="text-xs text-slate-500">
          {formatDual("Umumiy planshetda qabulni aynan siz tasdiqlaganingizni bildiradi (4–6 raqam).", 'На общем планшете показывает, что приёмку подтвердили именно вы (4–6 цифр).', 'On a shared tablet it shows that it was you who confirmed (4–6 digits).')}
        </p>
      </div>
      {hasPin && field(current, setCurrent, formatDual('Hozirgi PIN', 'Текущий PIN', 'Current PIN'))}
      {field(pin, setPin, formatDual('Yangi PIN', 'Новый PIN', 'New PIN'))}
      <button type="submit" disabled={busy || pin.length < 4 || (hasPin && current.length < 4)} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
        {busy && <Loader2 size={15} className="animate-spin" />} {formatDual('Saqlash', 'Сохранить', 'Save')}
      </button>
    </form>
  )
}
