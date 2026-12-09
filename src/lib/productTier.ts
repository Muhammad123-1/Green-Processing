import { Prisma } from '@prisma/client'
import { prisma } from './prisma'

/**
 * The 13 main ("asosiy") products: the 12 vegetables of the shop report
 * (SYRYE_12) plus box (246). Chlorine (231) is secondary since 2026-12-09
 * (owner's decision), like the other chemicals. Every other product is
 * secondary ("ikkilamchi"). Single source of truth for fifoSync and the
 * products page.
 */
export const MAIN_PRODUCT_IDS: readonly number[] = Object.freeze([
  230, 229, 234, 288, 285, 291, 292, 293, 294, 295, 233, 235, 246,
])

/**
 * Products whose FIFO stock the inventory sync keeps: the main products plus chlorine (231), which left the
 * main list but is still counted in the warehouse (its stock is written on the daily reports).
 */
export const STOCK_TRACKED_PRODUCT_IDS: readonly number[] = Object.freeze([...MAIN_PRODUCT_IDS, 231])

const MAIN_SET = new Set<number>(MAIN_PRODUCT_IDS)

export type ProductTier = 'MAIN' | 'SECONDARY'

export function getProductTier(productId: number): ProductTier {
  return MAIN_SET.has(productId) ? 'MAIN' : 'SECONDARY'
}

/**
 * Products explicitly deleted by a user. Deleting only sets isActive=false,
 * which the inventory sync also does to every secondary product, so deletions
 * are recorded here to keep them out of the secondary list.
 */
export const PRODUCT_DELETED_IDS_KEY = 'PRODUCT_DELETED_IDS'

type DeletedMap = Record<string, { deletedAt: string; deletedBy: string | null }>

function parseDeleted(value: string | null | undefined): DeletedMap {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as DeletedMap) : {}
  } catch {
    return {}
  }
}

export async function loadDeletedProductIds(): Promise<Set<number>> {
  const row = await prisma.setting.findUnique({ where: { key: PRODUCT_DELETED_IDS_KEY }, select: { value: true } })
  return new Set(
    Object.keys(parseDeleted(row?.value))
      .map(Number)
      .filter((n) => Number.isInteger(n))
  )
}

/** Soft-deletes a product and records the deletion atomically (advisory lock on the Setting key). */
export async function softDeleteProduct(productId: number, actor: string | null, actorUserId: number | null = null): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw(Prisma.sql`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${PRODUCT_DELETED_IDS_KEY}))`)
    const before = await tx.product.update({ where: { id: productId }, data: { isActive: false } })
    const row = await tx.setting.findUnique({ where: { key: PRODUCT_DELETED_IDS_KEY }, select: { value: true } })
    const map = parseDeleted(row?.value)
    map[String(productId)] = { deletedAt: new Date().toISOString(), deletedBy: actor }
    const value = JSON.stringify(map)
    await tx.setting.upsert({
      where: { key: PRODUCT_DELETED_IDS_KEY },
      create: { key: PRODUCT_DELETED_IDS_KEY, value, category: 'catalog' },
      update: { value },
    })
    await tx.auditLog.create({
      data: {
        tableName: 'Product',
        operation: 'DELETE',
        oldValues: JSON.stringify({ id: productId, name: before.name }),
        newValues: JSON.stringify({ id: productId, isActive: false, softDeleted: true, by: actor }),
        changedByUserId: actorUserId,
      },
    })
  })
}
