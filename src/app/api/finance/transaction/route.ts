import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canManageFinance } from '@/lib/supplyAuth'
import { DUPLICATE_WINDOW_MS, parseTransactionInput } from '@/lib/financeTransactionInput'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageFinance(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })

    const parsed = parseTransactionInput(await request.json().catch(() => null))
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const { bankAccountId, type, amount, category, description } = parsed.value

    const result = await prisma.$transaction(async (tx) => {
      const account = await tx.bankAccount.findUnique({ where: { id: bankAccountId } })
      if (!account) return { error: 'Hisob raqami topilmadi', status: 404 } as const

      // Double submit (two clicks, a retried request): the same movement by the same user moments ago
      const duplicate = await tx.transaction.findFirst({
        where: {
          bankAccountId,
          type,
          amount,
          description,
          userId: session.id,
          createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
        },
      })
      if (duplicate) return { error: 'Bu to‘lov hozirgina yozildi — takroriy yuborish bloklandi', status: 409 } as const

      const newTx = await tx.transaction.create({
        data: { bankAccountId, type, amount, category, description, userId: session.id },
      })
      const updated = await tx.bankAccount.update({
        where: { id: bankAccountId },
        data: { balance: { increment: type === 'INCOME' ? amount : -amount } },
      })
      return { newTx, account: updated }
    }, { isolationLevel: 'Serializable' })

    if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json(result, { status: 201 })
  } catch (error: any) {
    // two identical submits racing each other: the serializable transaction rejects the second one
    if (error?.code === 'P2034') return NextResponse.json({ error: 'Bu to‘lov hozirgina yozildi — takroriy yuborish bloklandi' }, { status: 409 })
    return serverErrorResponse(error, 'Error creating transaction', 'Tranzaksiya saqlashda xatolik')
  }
}
