import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { canManageFinance } from '@/lib/supplyAuth'
import { serverErrorResponse } from '@/lib/apiErrorResponse'

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageFinance(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })

    const { id: rawId } = await context.params
    const id = Number(rawId)
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Noto‘g‘ri tranzaksiya ID' }, { status: 400 })
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({ where: { id } })
      if (!existing) {
        return null
      }

      await tx.transaction.delete({ where: { id } })

      await tx.bankAccount.update({
        where: { id: existing.bankAccountId },
        data: {
          balance: existing.type === 'INCOME'
            ? { decrement: existing.amount }
            : { increment: existing.amount },
        },
      })

      // a deleted invoice payment no longer counts toward that invoice
      if (existing.invoiceId != null) {
        const inv = await tx.invoice.findUnique({ where: { id: existing.invoiceId } })
        if (inv && inv.status !== 'CANCELLED') {
          const paid = Math.max(0, Number(inv.paidAmount || 0) - Number(existing.amount || 0))
          await tx.invoice.update({
            where: { id: inv.id },
            data: { paidAmount: paid, status: paid <= 0 ? 'UNPAID' : paid >= Number(inv.totalAmount) ? 'PAID' : 'PARTIAL' },
          })
        }
      }

      return existing
    })

    if (!result) {
      return NextResponse.json({ error: 'Tranzaksiya topilmadi' }, { status: 404 })
    }

    return NextResponse.json({ deletedId: id })
  } catch (error) {
    return serverErrorResponse(error, 'DELETE /api/finance/transaction/[id]')
  }
}
