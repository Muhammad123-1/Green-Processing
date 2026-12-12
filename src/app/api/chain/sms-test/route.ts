import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isManagement, maskPhone, renderSms } from '@/lib/chainControl'
import { ChainError, loadChainSettings } from '@/lib/chainControlService'
import { contactsOf, deliverDispatch } from '@/lib/chainNotify'
import { chainErrorResponse, requireSession } from '@/lib/chainApi'

/** POST — one test SMS to one's own number, through the same outbox as the real ones */
export async function POST() {
  try {
    const { actor } = await requireSession()
    if (!isManagement(actor.role) || !actor.id) throw new ChainError("Ruxsat yo'q", 403)
    const [me] = await contactsOf(prisma, { id: actor.id })
    if (!me?.phone) throw new ChainError("Telefon raqamingiz HR kartasida yo'q yoki noto'g'ri yozilgan", 409)
    const { text } = renderSms('TEST', {})
    const now = new Date()
    const d = await prisma.notificationDispatch.create({
      data: { dedupeKey: `test:${actor.id}:${now.getTime()}`, channel: 'SMS', recipientUserId: actor.id, recipientName: actor.name, phone: me.phone, templateKey: 'TEST', text, createdAt: now },
    })
    await deliverDispatch(d.id, await loadChainSettings(), now)
    const { status, error } = await prisma.notificationDispatch.findUniqueOrThrow({ where: { id: d.id } })
    return NextResponse.json({ status, error, phone: maskPhone(me.phone) })
  } catch (error) {
    return chainErrorResponse(error, 'Chain SMS test')
  }
}
