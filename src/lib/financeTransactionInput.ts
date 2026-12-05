/** Validation of a money movement before it touches a bank balance. */
export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

/** A second identical payment within this window is treated as a double submit. */
export const DUPLICATE_WINDOW_MS = 30_000

export interface TransactionInput {
  bankAccountId: number
  type: TransactionType
  amount: number
  category: string
  description: string | null
}

export function parseTransactionInput(body: any): { ok: true; value: TransactionInput } | { ok: false; error: string } {
  const bankAccountId = Number(body?.bankAccountId)
  if (!Number.isInteger(bankAccountId) || bankAccountId <= 0) return { ok: false, error: 'Hisob raqami tanlanmagan' }
  const type = String(body?.type || '').toUpperCase()
  if (!(TRANSACTION_TYPES as readonly string[]).includes(type)) return { ok: false, error: 'Operatsiya turi noto‘g‘ri (INCOME yoki EXPENSE)' }
  const raw = typeof body?.amount === 'string' ? body.amount.replace(/\s/g, '').replace(',', '.') : body?.amount
  const amount = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Summa musbat son bo‘lishi kerak' }
  // so'm has no fractional unit in use: keep whole sums so balances do not drift
  const rounded = Math.round(amount)
  if (rounded <= 0) return { ok: false, error: 'Summa 1 so‘mdan kam bo‘lishi mumkin emas' }
  if (rounded > 1e13) return { ok: false, error: 'Summa juda katta' }
  const description = typeof body?.description === 'string' && body.description.trim() ? body.description.trim().slice(0, 500) : null
  const category = typeof body?.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 64) : 'GENERAL'
  return { ok: true, value: { bankAccountId, type: type as TransactionType, amount: rounded, category, description } }
}
