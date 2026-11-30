import fs from 'node:fs'
import path from 'node:path'
import { prisma } from '../src/lib/prisma'

const CACHE_PATH = path.resolve(__dirname, '.audit-source-cache.json')

/** PostgreSQL enforces this audit's read-only boundary, including accidental writes. */
export async function loadAuditSource(forceFresh = false) {
  if (!forceFresh && fs.existsSync(CACHE_PATH)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8'))
      if (cached && cached.arrivals && cached.expenses) {
        return cached as Awaited<ReturnType<typeof fetchFromDatabase>>
      }
    } catch {
      // cache corrupted, fallback to fetch
    }
  }

  const data = await fetchFromDatabase()
  try {
    fs.writeFileSync(CACHE_PATH, JSON.stringify(data), 'utf-8')
  } catch (err) {
    console.warn('Could not cache audit source locally:', err)
  }
  return data
}

async function fetchFromDatabase() {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`
    const [arrivals, expenses, acts, batches, transactions, products, warehouses, warehouseLogs, inspections, transfers, defects, wastage, production, customTemplates, balanceSettings] = await Promise.all([
      tx.shopArrival.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
      tx.shopExpense.findMany({ orderBy: { date: 'asc' } }),
      tx.incomingRawMaterialAct.findMany({ orderBy: [{ actDate: 'asc' }, { id: 'asc' }] }),
      tx.inventoryBatch.findMany({ include: { supplier: { select: { id: true, name: true } } }, orderBy: { id: 'asc' } }),
      tx.inventoryTransaction.findMany({ orderBy: { id: 'asc' } }),
      tx.product.findMany({ orderBy: { id: 'asc' } }),
      tx.warehouse.findMany(),
      tx.rawMaterialMovementLog.findMany({ orderBy: { id: 'asc' } }),
      tx.inspection.findMany({ select: { id: true, actNumber: true, inspectionDate: true, productId: true, supplierId: true, batchNumber: true, quantity: true, acceptedQuantity: true, status: true, customFields: true, createdAt: true } }),
      tx.stockTransfer.findMany({ orderBy: { id: 'asc' } }),
      tx.defectLog.findMany({ orderBy: { id: 'asc' } }),
      tx.executiveWastageLog.findMany({ orderBy: { id: 'asc' } }),
      tx.productionOrder.findMany({ orderBy: { id: 'asc' } }),
      tx.customTemplate.findMany({ select: { id: true, name: true, columns: true, createdAt: true, _count: { select: { records: true } } } }),
      tx.setting.findMany({ where: { OR: [{ key: { contains: 'balance', mode: 'insensitive' } }, { key: { contains: 'opening', mode: 'insensitive' } }, { key: { contains: 'invent', mode: 'insensitive' } }] } }),
    ])
    return { capturedAt: new Date().toISOString(), databaseReadOnly: true, arrivals, expenses, acts, batches, transactions, products, warehouses, warehouseLogs, inspections, transfers, defects, wastage, production, customTemplates, balanceSettings }
  }, { isolationLevel: 'RepeatableRead', timeout: 300000 })
}

export type AuditSource = Awaited<ReturnType<typeof loadAuditSource>>
