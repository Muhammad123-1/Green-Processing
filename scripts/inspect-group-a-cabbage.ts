import { prisma } from '../src/lib/prisma'

async function inspectGroupA() {
  console.log('--- DEEP INSPECTION OF GROUP A (Phase 2/3) SHOPEXPENSE RECORDS ---')

  const groupA_IDs = [2637, 2638, 2643, 2650, 2657, 2664, 2671, 2678, 2686, 2701, 2707, 3238]

  const expenses = await prisma.shopExpense.findMany({
    where: { id: { in: groupA_IDs } },
    orderBy: { date: 'asc' }
  })

  // Also fetch all shop arrivals for those dates to check incoming cabbage
  const dates = expenses.map(e => e.date)
  const arrivals = await prisma.shopArrival.findMany({
    where: {
      date: { in: dates },
      nomenclature: { contains: 'капуст', mode: 'insensitive' }
    }
  })

  console.log(`Found ${expenses.length} ShopExpense records and ${arrivals.length} matching cabbage ShopArrival records.`)

  let totalDiff = 0

  for (const exp of expenses) {
    console.log(`\n--------------------------------------------------`)
    console.log(`ShopExpense ID: ${exp.id} | Date: ${exp.date}`)
    const balances = exp.balances as any
    const materials = exp.materials as any
    const report = balances?.report

    // Check cabbage in balances
    // Cabbage is usually 'cabbage' or Russian key in balances
    console.log('balances.start:', JSON.stringify(balances?.start))
    console.log('balances.end:', JSON.stringify(balances?.end))
    console.log('balances.income:', JSON.stringify(balances?.income))
    console.log('balances.expense:', JSON.stringify(balances?.expense))
    console.log('balances.kitchen:', JSON.stringify(balances?.kitchen))

    if (report) {
      console.log('report.balances:', JSON.stringify(report.balances))
    }

    // Check matching arrivals on this date
    const dayArrivals = arrivals.filter(a => a.date === exp.date)
    console.log(`Matching Arrivals on ${exp.date}: ${dayArrivals.length}`)
    for (const arr of dayArrivals) {
      console.log(`   Arrival ID: ${arr.id}, Nom: ${arr.nomenclature}, Qty: ${arr.quantity}, Decision: ${arr.finalDecision || 'none'}`)
    }
  }

  await prisma.$disconnect()
}

inspectGroupA().catch(console.error)
