import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPin, isPin, verifyPin } from '@/lib/chainPin'
import { ChainError } from '@/lib/chainControlService'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'

/** GET — is a PIN set? (never the PIN or its hash) */
export async function GET() {
  try {
    const { actor } = await requireSession()
    const u = actor.id ? await prisma.user.findUnique({ where: { id: actor.id }, select: { pinHash: true } }) : null
    return NextResponse.json({ hasPin: Boolean(u?.pinHash) })
  } catch (error) {
    return chainErrorResponse(error, 'PIN GET')
  }
}

const schema = z.object({ pin: z.string(), currentPin: z.string().nullish() })

/** POST { pin, currentPin? } — set one's own PIN; changing it needs the old one */
export async function POST(request: NextRequest) {
  try {
    const { actor } = await requireSession()
    const input = schema.parse(await request.json().catch(() => ({})))
    if (!isPin(input.pin)) throw new ChainError("PIN 4–6 ta raqamdan iborat bo'lsin")
    const u = actor.id ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true, pinHash: true } }) : null
    if (!u) throw new ChainError('Foydalanuvchi topilmadi', 404)
    if (u.pinHash) await verifyPin(u.id, input.currentPin || '')
    const pinHash = await hashPin(input.pin)
    await prisma.$transaction([
      prisma.user.update({ where: { id: u.id }, data: { pinHash, pinFailedCount: 0, pinLockedUntil: null } }),
      prisma.chainEvent.create({ data: { entityType: 'USER', entityId: u.id, event: u.pinHash ? 'PIN_CHANGED' : 'PIN_SET', actorId: u.id, actorName: actor.name, actorRole: actor.role } }),
    ])
    return NextResponse.json({ hasPin: true })
  } catch (error) {
    return chainErrorResponse(error, 'PIN POST')
  }
}
