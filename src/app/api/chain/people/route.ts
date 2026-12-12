import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canClaim, chainActiveOn } from '@/lib/chainControl'
import { loadChainSettings } from '@/lib/chainControlService'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'
import { tashkentDate } from '@/lib/reportPeriod'

/** GET — how confirming works now, and on a shared tablet the colleagues who can confirm with a PIN */
export async function GET() {
  try {
    const { actor } = await requireSession()
    const s = await loadChainSettings()
    const users =
      s.requirePin && canClaim(actor)
        ? await prisma.user.findMany({ where: { role: actor.role, isActive: true }, select: { id: true, name: true, pinHash: true }, orderBy: { name: 'asc' } })
        : []
    return NextResponse.json({
      role: String(actor.role).toUpperCase(),
      today: tashkentDate(),
      active: chainActiveOn(s, tashkentDate()),
      chainStartDate: s.enabled ? s.chainStartDate : null,
      chainFields: s.chainFields,
      requirePin: s.requirePin,
      blindReceiving: s.blindReceiving,
      cancelWindowMinutes: s.cancelWindowMinutes,
      people: users.map((u) => ({ id: u.id, name: u.name, hasPin: Boolean(u.pinHash) })),
    })
  } catch (error) {
    return chainErrorResponse(error, 'Chain people')
  }
}
