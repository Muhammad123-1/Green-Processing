import { prisma } from '../src/lib/prisma'

async function verifyProducts() {
  console.log('--- INDEPENDENT DATABASE VERIFICATION OF PRODUCTS 216, 217, 226, 227, 228, 229, 230, 233, 299 ---')

  const targetIds = [216, 217, 226, 227, 228, 229, 230, 233, 299]

  const products = await prisma.product.findMany({
    where: { id: { in: targetIds } },
    include: {
      batches: { select: { id: true, batchNumber: true, quantity: true, cost: true, createdAt: true } },
      _count: { select: { batches: true, salesOrderItems: true, purchaseOrderItems: true } }
    },
    orderBy: { id: 'asc' }
  })

  // For each product, check mentions in ShopArrival, ShopExpense, and IncomingRawMaterialAct
  for (const p of products) {
    console.log(`\n==================================================`)
    console.log(`Product ID: ${p.id}`)
    console.log(`Name: "${p.name}" | Code: ${p.code ? `"${p.code}"` : 'null'}`)
    console.log(`Type: ${p.type} | Category: ${p.category ? `"${p.category}"` : 'null'} | Unit: ${p.unit}`)
    console.log(`isActive: ${p.isActive} | MinStock: ${p.minStockLevel} | ShelfLife: ${p.shelfLifeDays} days`)
    console.log(`Relations: batches=${p._count.batches}, salesOrders=${p._count.salesOrderItems}, purchaseOrders=${p._count.purchaseOrderItems}`)
    if (p.batches.length > 0) {
      console.log(`Batches:`, p.batches.map(b => `${b.batchNumber} (qty: ${b.quantity}, cost: ${b.cost})`).join(', '))
    }

    // Check occurrences in IncomingRawMaterialAct
    const acts = await prisma.incomingRawMaterialAct.findMany({
      where: {
        productName: { contains: p.name, mode: 'insensitive' }
      },
      select: { id: true, actNumber: true, actDate: true, productName: true, warehouseKg: true, pricePerKg: true },
      take: 5
    })
    const totalActs = await prisma.incomingRawMaterialAct.count({
      where: { productName: { contains: p.name, mode: 'insensitive' } }
    })
    console.log(`Mentions in IncomingRawMaterialAct: ${totalActs} acts found`)
    if (acts.length > 0) {
      console.log(`   Sample acts:`, acts.map(a => `Act ${a.id} (${a.actDate}, "${a.productName}", ${a.warehouseKg} kg, ${a.pricePerKg} uzs)`).join('; '))
    }

    // Check occurrences in ShopArrival
    const arrivals = await prisma.shopArrival.findMany({
      where: {
        nomenclature: { contains: p.name, mode: 'insensitive' }
      },
      select: { id: true, date: true, nomenclature: true, quantity: true },
      take: 5
    })
    const totalArrivals = await prisma.shopArrival.count({
      where: { nomenclature: { contains: p.name, mode: 'insensitive' } }
    })
    console.log(`Mentions in ShopArrival: ${totalArrivals} arrivals found`)
    if (arrivals.length > 0) {
      console.log(`   Sample arrivals:`, arrivals.map(a => `Arr ${a.id} (${a.date}, "${a.nomenclature}", ${a.quantity})`).join('; '))
    }
  }

  await prisma.$disconnect()
}

verifyProducts().catch(console.error)
