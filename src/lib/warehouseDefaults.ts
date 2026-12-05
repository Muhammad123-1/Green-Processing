import { prisma } from './prisma'

type WarehouseReader = { warehouse: { findFirst: typeof prisma.warehouse.findFirst } }

/**
 * The raw-material warehouse incoming stock is received into when the caller
 * does not choose one explicitly. Returns null if no RAW warehouse exists
 * (the batch is then stored without a warehouse rather than in a wrong one).
 */
export async function getDefaultRawWarehouseId(db: WarehouseReader = prisma): Promise<number | null> {
  const wh = await db.warehouse.findFirst({ where: { type: 'RAW' }, orderBy: { id: 'asc' }, select: { id: true } })
  return wh?.id ?? null
}
