import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { ChainError, loadChainSettings } from '@/lib/chainControlService'
import { canSeeTransfers, chainErrorResponse, parseId, publicTransfer, requireSession, transferScope } from '@/lib/chainApi'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { actor } = await requireSession()
    if (!canSeeTransfers(actor.role)) throw new ChainError("Ruxsat yo'q", 403)
    const id = parseId((await params).id)
    const [settings, transfer] = await Promise.all([
      loadChainSettings(),
      prisma.stockTransfer.findFirst({ where: { AND: [{ id }, transferScope(actor.role)] }, include: { product: true, batch: true } }),
    ])
    if (!transfer) throw new ChainError('Transfer hujjati topilmadi', 404)
    return NextResponse.json(publicTransfer(transfer, actor.role, settings))
  } catch (error) {
    return chainErrorResponse(error, 'Transfer GET')
  }
}

/** A signed-off document is never rewritten: a mistake is cancelled while it waits, or decided in its case. */
export async function PUT() {
  return NextResponse.json({ error: "Hujjat tahrirlanmaydi: kutilayotganini bekor qilib, yangisini yarating. Tasdiqlangani faqat farq ishi orqali tuzatiladi" }, { status: 409 })
}

export async function DELETE() {
  return NextResponse.json({ error: "Hujjat o'chirilmaydi: kutilayotganini «Bekor qilish» orqali to'xtating" }, { status: 405, headers: { Allow: 'GET' } })
}
