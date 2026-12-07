import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { calculateSupplierDebts } from '@/lib/supplierDebts'
import { canManageFinance } from '@/lib/supplyAuth'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageFinance(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })

    // Check if any accounts exist, create defaults if empty
    const accountsCount = await prisma.bankAccount.count()
    if (accountsCount === 0) {
      await prisma.bankAccount.createMany({
        data: [
          { name: 'Asosiy Hisob Raqam (Bank)', currency: 'UZS', balance: 0 },
          { name: 'Naqd Kassa', currency: 'UZS', balance: 0 },
          { name: 'Karta (Humo/Uzcard)', currency: 'UZS', balance: 0 }
        ]
      })
    }

    // Fetch accounts, recent transactions, unpaid purchase invoices, and real supplier debts from daily checklist/arrivals
    // (the system has no sales: only supplier-side invoices exist)
    const [accounts, transactions, invoices, debtsData] = await Promise.all([
      prisma.bankAccount.findMany({
        orderBy: { id: 'asc' }
      }),
      prisma.transaction.findMany({
        take: 50,
        orderBy: { date: 'desc' },
        include: { bankAccount: true }
      }),
      prisma.invoice.findMany({
        where: { status: { not: 'PAID' }, type: 'PURCHASE_INVOICE' },
        orderBy: { issuedDate: 'desc' },
      }),
      // a failed calculation is reported as unknown (null), never as "no debt"
      calculateSupplierDebts().catch((err) => {
        console.error('Failed to calculate debts for finance route:', err)
        return null
      })
    ])

    return NextResponse.json({
      accounts,
      transactions,
      invoices,
      totalSupplierDebt: debtsData ? debtsData.summary.totalOutstandingDebtUzs : null,
      suppliersWithDebtCount: debtsData ? debtsData.summary.suppliersWithDebtCount : null,
      debtsSummary: debtsData?.summary ?? null,
      debtsError: debtsData ? null : "Ta'minotchi qarzlarini hisoblab bo'lmadi",
    })
  } catch (error: any) {
    console.error('Error fetching finance data:', error)
    return NextResponse.json({ error: 'Moliya ma\'lumotlarini yuklashda xatolik' }, { status: 500 })
  }
}
