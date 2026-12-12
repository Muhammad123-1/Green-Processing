/**
 * Today's plan for the storekeeper: what to hand over to the shop, and «given».
 *   GET                        materials of today's plan, how much was given, the day's handovers
 *   POST { date, field, qty }  adds the amount on top of the day's issue (header Idempotency-Key: one press)
 */
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { extractIdempotencyKey, withIdempotencyGuard } from '@/lib/idempotencyGuard'
import { ChainError } from '@/lib/chainControlService'
import { chainErrorResponse, finishLater, qtyInput, requireSession } from '@/lib/chainApi'
import { canIssueFromPlan, issueFromPlan, loadPlanIssueView } from '@/lib/planIssueService'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  try {
    const { actor } = await requireSession()
    if (!canIssueFromPlan(actor.role)) throw new ChainError("Ruxsat yo'q", 403)
    return NextResponse.json(await loadPlanIssueView())
  } catch (e) {
    return chainErrorResponse(e, 'Plan issue GET')
  }
}

const issueBody = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana noto'g'ri"), field: z.string().min(1), qty: qtyInput })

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
    return NextResponse.json(await loadPlanIssueView(), { status: result.statusCode })
  } catch (e) {
    return chainErrorResponse(e, 'Plan issue POST')
  }
}
