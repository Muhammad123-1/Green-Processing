/**
 * Purchase drafts from the daily plan (Supply orders page).
 *   GET                                   open drafts, recently ordered / cancelled, active suppliers
 *   PATCH { id, action: 'order', supplierId | supplierName, price, expectedDate, timeRange?, quantity?, notes? }
 *   PATCH { id, action: 'cancel', note }
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canManagePurchaseOrders, canViewSupply } from '@/lib/supplyAuth'
import { DraftError, cancelDraft, loadDrafts, orderDraft } from '@/lib/purchaseDraftService'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
    return NextResponse.json({ ...(await loadDrafts()), canOrder: canManagePurchaseOrders(session.role) })
  } catch (e) {
    return serverErrorResponse(e, 'plan-drafts GET')
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManagePurchaseOrders(session.role)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
    const body = await request.json().catch(() => ({}))
    const user = session.name || 'user'
    const result = body.action === 'order' ? await orderDraft(body, user) : body.action === 'cancel' ? await cancelDraft(body, user) : null
    if (!result) throw new DraftError("Noma'lum amal")
    try {
      invalidateSupplyDashboardCache()
    } catch {}
    return NextResponse.json(result)
  } catch (e) {
    if (e instanceof DraftError) return NextResponse.json({ error: e.message }, { status: e.status })
    return serverErrorResponse(e, 'plan-drafts PATCH')
  }
}
