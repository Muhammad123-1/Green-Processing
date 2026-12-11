/** GET /api/integrations/1c/status (admin, director): settings filled?, what is mirrored, the last runs. Does not call 1C. */
import { NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { oneCConfig } from '@/lib/onec/odata'
import { syncEntities } from '@/lib/onec/sync'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['ADMIN', 'DIRECTOR'].includes(String(session.role).toUpperCase())) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
  const cfg = oneCConfig()
  const [counts, runs] = await Promise.all([
    prisma.oneCObject.groupBy({ by: ['entity'], _count: { _all: true }, _max: { syncedAt: true } }),
    prisma.oneCSyncRun.findMany({ orderBy: { startedAt: 'desc' }, take: 15 }),
  ])
  return NextResponse.json({
    configured: Boolean(cfg),
    url: cfg?.url ?? process.env.ONEC_ODATA_URL ?? null,
    user: cfg?.user ?? process.env.ONEC_ODATA_USER ?? null,
    cfAccess: Boolean(cfg?.cfId && cfg?.cfSecret),
    entities: syncEntities(),
    mirrored: counts.map((c) => ({ entity: c.entity, count: c._count._all, lastSync: c._max.syncedAt })),
    runs,
  })
}
