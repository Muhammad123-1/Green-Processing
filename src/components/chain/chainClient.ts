'use client'

/** Client side of the confirmation chain: types, requests and the words shared by its screens. */
import { useCallback, useEffect, useState } from 'react'
import type { RecipientKind } from '@/lib/chainControl'

export interface ChainMeta {
  /** the signed-in person's role */
  role: string
  today: string
  active: boolean
  chainStartDate: string | null
  chainFields: string[]
  requirePin: boolean
  blindReceiving: boolean
  cancelWindowMinutes: number
  people: { id: number; name: string; hasPin: boolean }[]
}
export interface ChainDoc {
  id: number
  version: number
  transferNumber: string
  status: string
  expenseField: string | null
  product: { name: string }
  receiverRole: string | null
  workDate: string | null
  issuedQuantity: number | null
  receivedQuantity: number | null
  discrepancyReason: string | null
  issuedUnit: string
  issuedByName: string | null
  receivedByName: string | null
  dueAt: string | null
  createdAt: string
  cancelReason: string | null
  notes: string | null
  blind: boolean
}
export interface ChainCase {
  id: number
  number: string
  kind: string
  entityId: number
  workDate: string
  expenseField: string | null
  materialName: string
  unit: string
  issuedQty: number
  receivedQty: number
  diffQty: number
  issuerName: string
  receiverName: string
  receiverReason: string | null
  rejectCategory: string | null
  issuerExplanation: string | null
  issuerConfirmedReturn: boolean
  explainDueAt: string | null
  qcNote: string | null
  qcByName: string | null
  status: string
  resolution: string | null
  lossQty: number | null
  lossType: string | null
  resolutionNote: string | null
  resolvedByName: string | null
  createdAt: string
  settled: boolean
  can: { explain: boolean; qcReview: boolean; resolve: boolean }
  resolutions: string[]
}

export class ApiError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message)
  }
}
export async function api<T = any>(url: string, body?: unknown, opts: { method?: string; key?: string } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (body === undefined ? 'GET' : 'POST'),
    cache: 'no-store',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(opts.key ? { 'Idempotency-Key': opts.key } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).catch(() => {
    throw new ApiError("Internet yo'q: qayta urinib ko'ring")
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(json.error || `Xatolik (${res.status})`, json.code, res.status)
  return json
}

/** Loads now, again every `seconds` while the tab is visible, and when the tab comes back. */
export function usePolled<T>(load: () => Promise<T>, seconds = 30): { data: T | null; error: string | null; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setData(await load())
      setError(null)
    } catch (e: any) {
      setError(e?.message || 'Xatolik')
    }
  }, [load])
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) void reload()
    }
    void reload()
    const id = setInterval(tick, seconds * 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [reload, seconds])
  return { data, error, reload }
}
/** The current moment, refreshed often enough for «12 min left». */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(id)
  }, [])
  return now
}

export const fmtQty = (n: number | null | undefined) => (n == null ? '—' : (Math.round(n * 1000) / 1000).toLocaleString('uz-UZ'))
export const hhmm = (d: string) => new Date(d).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' })
export const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)

type Dual = (uz: string, ru: string) => string
export const minutesText = (min: number, f: Dual) =>
  min < 60
    ? `${min} ${f('daq', 'мин')}`
    : min < 1440
      ? `${Math.floor(min / 60)} ${f('soat', 'ч')} ${min % 60} ${f('daq', 'мин')}`
      : `${Math.floor(min / 1440)} ${f('kun', 'дн')}`
export const sideName = (role: string | null | undefined, f: Dual) => (role === 'KITCHEN' ? f('Oshxona', 'Кухня') : role === 'WAREHOUSE' ? f('Sklad', 'Склад') : f('Sex', 'Цех'))
export const REJECT_LABELS: Record<string, [string, string]> = {
  NOT_RECEIVED: ['Mahsulot kelmadi', 'Товар не поступил'],
  WRONG_ITEM: ['Boshqa mahsulot keldi', 'Пришёл другой товар'],
  QUALITY: ['Sifati yomon', 'Плохое качество'],
  OTHER: ['Boshqa sabab', 'Другая причина'],
}
export const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-dark-700 dark:bg-dark-850 dark:text-white'
export const BTN = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-50'
export const NOTE_RED = 'rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200'

/** who is told of a wait, by the ladder's recipient kinds */
export const WHO: Record<RecipientKind, [string, string]> = {
  ASSIGNEE: ["Mas'ul xodim", 'Ответственный'],
  ROLE_LEAD: ["Bo'lim boshlig'i", 'Руководитель'],
  ISSUER: ['Bergan xodim', 'Выдавший'],
  DIRECTOR: ['Direktor', 'Директор'],
}
