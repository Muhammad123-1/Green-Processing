import { prisma } from '../src/lib/prisma'

async function scanAllCabbage() {
  console.log('--- SCANNING ALL SHOPEXPENSE RECORDS FOR CABBAGE DISCREPANCIES ---')

  const allExpenses = await prisma.shopExpense.findMany({
    orderBy: { date: 'asc' }
  })

  console.log(`Total ShopExpense records: ${allExpenses.length}`)

  const discrepancies: Array<{
    id: number
    date: string
    start: number
    income: number
    expense: number
    calculatedEnd: number
    writtenEnd: number
    diff: number
    status: string
    updatedBy: string
  }> = []

  for (const exp of allExpenses) {
    const balances = exp.balances as any
    if (!balances?.start?.cabbage && !balances?.end?.cabbage && !balances?.expense?.cabbage && !balances?.income?.cabbage) {
      continue
    }

    const start = Number(balances?.start?.cabbage ?? 0)
    const income = Number(balances?.income?.cabbage ?? 0)
    const expense = Number(balances?.expense?.cabbage ?? 0)
    const writtenEnd = Number(balances?.end?.cabbage ?? 0)
    const calculatedEnd = Math.round((start + income - expense) * 100) / 100
    const diff = Math.round((calculatedEnd - writtenEnd) * 100) / 100

    if (Math.abs(diff) > 0.01) {
      discrepancies.push({
        id: exp.id,
        date: exp.date,
        start,
        income,
        expense,
        calculatedEnd,
        writtenEnd,
        diff,
        status: balances?.report?.status || 'none',
        updatedBy: balances?.report?.updatedBy || 'none'
      })
    }
  }

  console.log(`\nTotal days with Cabbage Discrepancy (|diff| > 0.01 kg): ${discrepancies.length}`)
  let totalDiff = 0
  for (const d of discrepancies) {
    totalDiff = Math.round((totalDiff + d.diff) * 100) / 100
    console.log(`ID: ${d.id} | Date: ${d.date} | Start: ${d.start} | In: ${d.income} | Out: ${d.expense} | CalcEnd: ${d.calculatedEnd} | WritEnd: ${d.writtenEnd} | Diff: ${d.diff} kg | Status: ${d.status}`)
  }
  console.log(`\n>>> TRUE DATABASE TOTAL CABBAGE DISCREPANCY: ${totalDiff} kg across ${discrepancies.length} days <<<`)

  await prisma.$disconnect()
}

scanAllCabbage().catch(console.error)
