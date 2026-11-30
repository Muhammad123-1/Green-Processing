import { prisma } from '../src/lib/prisma'

async function inspectCabbage() {
  console.log('--- INDEPENDENT DATABASE VERIFICATION OF ALL 24 IDS ---')

  const groupA_IDs = [2637, 2638, 2643, 2650, 2657, 2664, 2671, 2678, 2686, 2701, 2707, 3238]
  const groupB_IDs = [2801, 2803, 2806, 2808, 2811, 2814, 2816, 2819, 2822, 2824, 2826, 2828]
  const allTargetIDs = Array.from(new Set([...groupA_IDs, ...groupB_IDs]))

  const foundRecords = await prisma.shopExpense.findMany({
    where: { id: { in: allTargetIDs } },
    orderBy: { id: 'asc' }
  })

  console.log(`Requested ${allTargetIDs.length} IDs. Found in ShopExpense: ${foundRecords.length}`)
  
  const foundMap = new Map(foundRecords.map(r => [r.id, r]))

  console.log('\n=== GROUP A (Phase 2/3 IDs) ===')
  for (const id of groupA_IDs) {
    const rec = foundMap.get(id)
    if (!rec) {
      console.log(`ID ${id}: NOT FOUND in ShopExpense!`)
    } else {
      console.log(`ID ${id}: Found! Date=${rec.date}, isEdited=${rec.isEdited}`)
      const balances = rec.balances as any
      console.log(`   balances keys:`, balances ? Object.keys(balances) : 'null')
      if (balances?.report) {
        console.log(`   report.status:`, balances.report.status, `updatedBy:`, balances.report.updatedBy)
      }
    }
  }

  console.log('\n=== GROUP B (Phase 4 IDs) ===')
  for (const id of groupB_IDs) {
    const rec = foundMap.get(id)
    if (!rec) {
      console.log(`ID ${id}: NOT FOUND in ShopExpense!`)
    } else {
      console.log(`ID ${id}: Found! Date=${rec.date}, isEdited=${rec.isEdited}`)
      const balances = rec.balances as any
      console.log(`   balances keys:`, balances ? Object.keys(balances) : 'null')
      if (balances?.report) {
        console.log(`   report.status:`, balances.report.status, `updatedBy:`, balances.report.updatedBy)
      }
    }
  }

  // Also check if Group B IDs exist in IncomingRawMaterialAct or ShopArrival!
  const actsB = await prisma.incomingRawMaterialAct.findMany({
    where: { id: { in: groupB_IDs } },
    select: { id: true, actNumber: true, actDate: true, productName: true, warehouseKg: true }
  })
  console.log(`\nGroup B IDs in IncomingRawMaterialAct: found ${actsB.length}`)
  for (const act of actsB) {
    console.log(`   Act ID ${act.id}: Date=${act.actDate}, Product=${act.productName}, Weight=${act.warehouseKg}`)
  }

  const arrivalsB = await prisma.shopArrival.findMany({
    where: { id: { in: groupB_IDs } },
    select: { id: true, date: true, nomenclature: true, quantity: true }
  })
  console.log(`\nGroup B IDs in ShopArrival: found ${arrivalsB.length}`)
  for (const arr of arrivalsB) {
    console.log(`   Arrival ID ${arr.id}: Date=${arr.date}, Nom=${arr.nomenclature}, Qty=${arr.quantity}`)
  }

  await prisma.$disconnect()
}

inspectCabbage().catch(console.error)
