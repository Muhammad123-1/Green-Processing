/**
 * Today's plan for the storekeeper: what to hand over to the shop, and «given».
 *   GET                        materials of today's plan, how much was given, the day's handovers
 *   PATCH { date, ids }        production confirms that it received these handovers
 *   PATCH { date, id, reject: { category, note } }  production refuses one: its amount leaves the day's issue
 *   POST { date, field, qty }  adds the amount on top of the day's issue (header Idempotency-Key: one press)
 */
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { extractIdempotencyKey, withIdempotencyGuard } from '@/lib/idempotencyGuard'
import { ChainError } from '@/lib/chainControlService'
import { REJECT_CATEGORIES } from '@/lib/chainControl'
import { chainErrorResponse, finishLater, qtyInput, requireSession, textInput } from '@/lib/chainApi'
import { canIssueFromPlan, canSeePlanIssues, confirmFromPlan, issueFromPlan, loadPlanIssueView, rejectFromPlan } from '@/lib/planIssueService'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  try {
    const { actor } = await requireSession()
    if (!canSeePlanIssues(actor.role)) throw new ChainError("Ruxsat yo'q", 403)
    return NextResponse.json(await loadPlanIssueView(actor.role))
  } catch (e) {
    return chainErrorResponse(e, 'Plan issue GET')
  }
}

const dateInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana noto'g'ri")
const issueBody = z.object({ date: dateInput, field: z.string().min(1), qty: qtyInput })

const confirmBody = z.object({ date: dateInput, ids: z.array(z.string().min(1).max(100)).min(1).max(200) })
const rejectBody = z.object({
  date: dateInput,
  id: z.string().min(1).max(100),
  reject: z
    .object({ category: z.enum(REJECT_CATEGORIES, { errorMap: () => ({ message: 'Rad etish sababini tanlang' }) }), note: textInput.default('') })
    .refine((r) => r.category !== 'OTHER' || r.note.length > 0, 'Sababini yozing'),
})

export async function PATCH(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    const body = await request.json().catch(() => ({}))
    if (body?.reject) {
      const { date, id, reject } = rejectBody.parse(body)
      finishLater(await rejectFromPlan({ date, id, ...reject }, actor))
    } else await confirmFromPlan(confirmBody.parse(body), actor)
    return NextResponse.json(await loadPlanIssueView(actor.role))
  } catch (e) {
    return chainErrorResponse(e, 'Plan issue PATCH')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    if (!canIssueFromPlan(actor.role)) throw new ChainError('Mahsulotni faqat sklad beradi', 403)
    const body = issueBody.parse(await request.json().catch(() => ({})))
    const key = extractIdempotencyKey(request)
    if (!key) throw new ChainError("So'rov kaliti yo'q: sahifani yangilang")
    const result = await withIdempotencyGuard({
      scope: `plan-issue:${actor.id}`,
      key,
      payload: body,
      execute: async () => {
        finishLater(await issueFromPlan({ ...body, key }, actor))
        return { statusCode: 201, body: { ok: true } }
      },
    })
    return NextResponse.json(await loadPlanIssueView(actor.role), { status: result.statusCode })
  } catch (e) {
    return chainErrorResponse(e, 'Plan issue POST')
  }
}
