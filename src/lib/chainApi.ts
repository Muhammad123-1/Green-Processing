/** Shared by the /api/transfers and /api/chain routes: session, errors, what each role may see. */
import { NextResponse, after } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/app/actions/auth'
import { serverErrorResponse } from './apiErrorResponse'
import { ChainError, loadChainSettings, syncChainDates, type ChainActor, type ChainResult } from './chainControlService'
import { PinError } from './chainPin'
import { deliverAll } from './chainNotify'
import { parseQty } from './chainControl'

export type ApiSession = NonNullable<Awaited<ReturnType<typeof getSession>>>

/** The signed-in person, or an error the route's catch turns into 401. */
export async function requireSession(): Promise<{ session: ApiSession; actor: ChainActor }> {
  const session = await getSession()
  if (!session) throw new ChainError('Unauthorized', 401)
  return { session, actor: { id: Number(session.id) || null, role: String(session.role || '').trim().toUpperCase(), name: session.name || 'Xodim', method: 'SESSION' } }
}

export function chainErrorResponse(e: unknown, context: string) {
  if (e instanceof ChainError || e instanceof PinError) return NextResponse.json({ error: e.message, ...(e.code ? { code: e.code } : {}) }, { status: e.status })
  if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0]?.message || "Ma'lumot noto'g'ri" }, { status: 400 })
  if (e instanceof Error && e.message.startsWith('IDEMPOTENCY_PAYLOAD_CONFLICT')) return NextResponse.json({ error: "Bu so'rov boshqa ma'lumot bilan yuborilgan: sahifani yangilang" }, { status: 409 })
  return serverErrorResponse(e, context)
}

/** Stock, reports and messages follow the saved change; the platform keeps the request alive until they finish. */
export function finishLater(r: Pick<ChainResult<unknown>, 'expenseDates' | 'dispatchIds'>) {
  if (!r.expenseDates.length && !r.dispatchIds.length) return
  after(async () => {
    try {
      if (r.dispatchIds.length) await deliverAll(r.dispatchIds, await loadChainSettings())
      await syncChainDates(r.expenseDates)
    } catch (e) {
      console.error('Chain follow-up:', e)
    }
  })
}

export const parseId = (raw: string) => {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) throw new ChainError("ID noto'g'ri")
  return id
}

// ------------------------------------------------------------------------------------------------ input
export const qtyInput = z.union([z.string(), z.number()], { errorMap: () => ({ message: 'Miqdorni kiriting' }) }).transform((v, ctx) => {
  const n = parseQty(v)
  if (n == null) {
    ctx.addIssue({ code: 'custom', message: "Miqdor 0 dan katta son bo'lishi kerak" })
    return z.NEVER
  }
  return n
})
export const textInput = z.string().trim().max(500, 'Matn 500 belgidan oshmasin')
export const versionInput = z.number({ required_error: "Hujjat versiyasi yuborilmadi: sahifani yangilang" }).int()
export const personInput = { actorUserId: z.number().int().positive().nullish(), pin: z.string().max(6).nullish() }
/** a photo uploaded by /api/upload: never an address of somebody else's site typed in by hand */
export const photoInput = z
  .string()
  .max(500)
  .refine((u) => u.startsWith('/uploads/') || Boolean(process.env.R2_PUBLIC_URL && u.startsWith(process.env.R2_PUBLIC_URL)), "Surat manzili noto'g'ri")
  .nullish()

/** Nobody confirms for somebody else: the old «accepted at once» fields are refused, not ignored. */
export function refuseOnBehalf(body: any) {
  if (body && ('autoAccept' in body || 'receiverName' in body)) {
    throw new ChainError("Boshqa odam nomidan qabul qilib bo'lmaydi: mahsulotni oluvchi o'z akkauntidan tasdiqlaydi", 400)
  }
}

export { canSeeTransfers, publicTransfer, transferScope } from './chainRead'
