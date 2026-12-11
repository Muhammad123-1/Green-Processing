import { NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { QUALITY_ACT_ROLES } from '@/lib/qualityActs'

export const dynamic = 'force-dynamic'

/**
 * GET /api/quality-acts/paper: the rejection and conditional-acceptance acts written on paper before
 * the system had them (photos + the text copied from them), newest first.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = String(session.role || '').toUpperCase()
  if (role !== 'ADMIN' && !QUALITY_ACT_ROLES.includes(role)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
  const rows = await prisma.paperQualityAct.findMany({ orderBy: [{ actDate: 'desc' }, { id: 'desc' }] })
  return NextResponse.json({
    acts: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      actNumber: r.actNumber,
      actDate: r.actDate,
      productName: r.productName,
      supplier: r.supplierName || r.supplierWritten,
      quantityText: r.quantityText,
      reason: r.reason,
      decision: r.decision,
      accepted: r.accepted,
      photos: ((r.photos as any[]) || []).map((p) => ({ url: p.url, originalUrl: p.originalUrl })),
    })),
  })
}
