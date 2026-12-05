/**
 * One-off data cleanup (2026-12) for issues found by the integrity audit.
 *
 *  A. ShopArrival: the 2026-11-03 import wrote 2025-09-15..19 twice (second copy has
 *     ids >= 7500 and renumbered batches 1/2/3). Every second-copy row is matched to
 *     its first-copy twin (same date + name, same qty or qty 0); only matched rows are deleted.
 *  B. Product: spelling variants of one product are merged into the keeper id
 *     (all productId columns re-pointed, then the variant is deleted).
 *  C. Supplier: Cyrillic/Latin duplicates merged; the variant spelling is kept as the
 *     keeper's shortName so name lookups from ShopArrival.supplier still resolve.
 *  D. InventoryBatch: warehouseId NULL -> the RAW warehouse.
 *
 * Usage:  npx tsx scripts/db-cleanup-2026-12.ts [--apply]
 */
import fs from 'node:fs'
import path from 'node:path'
import { Prisma, PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const APPLY = process.argv.includes('--apply')

// keeper <- variants. Ambiguous groups (mask colours, salt vs iodised salt,
// dispenser vs roll towels, plain vs vacuum bags, FINISHED_GOOD rows) are intentionally left alone.
const PRODUCT_MERGES: Record<number, number[]> = {
  229: [226], // Томат <- Tomat
  230: [227, 299], // Салат Айсберг <- Ayzberg, Айсберг
  232: [247, 298], // пакеты для томатов <- Томат пакет, ... 30*35
  237: [252], // Сорбат калия <- (AN)
  251: [238, 270], // ПЕРЧАТКА (Л)
  250: [239, 269], // ПЕРЧАТКА (М)
  240: [267], // Халат медецинский
  242: [286], // пакеты для айзберг
  254: [274], // SUMA BAK D <- suma bac
  256: [277, 296], // шапка белая
  273: [280], // салфетки столовые
  288: [284], // Огурцы свежие <- Огурцы
  290: [289], // Этикетки-Стикер <- ЭТИКЕТКА
}
const SUPPLIER_MERGES: Array<{ keep: number; drop: number }> = [
  { keep: 22, drop: 118 }, // strich biznes <- Стрич Бизнес
  { keep: 41, drop: 117 }, // ECO-GROW <- eco grow
  { keep: 74, drop: 94 }, // Zarkent polimer <- Заркент полимер
]

type Col = { table: string; column: string }
async function columnsLike(db: Prisma.TransactionClient | PrismaClient, pattern: string, extra: string[] = []): Promise<Col[]> {
  const rows: Array<{ table_name: string; column_name: string }> = await db.$queryRawUnsafe(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema='public' AND (column_name ILIKE $1 OR column_name = ANY($2::text[]))`,
    pattern,
    extra,
  )
  return rows.map((r) => ({ table: r.table_name, column: r.column_name }))
}

async function planArrivalDuplicates() {
  const rows: Array<{ id: number; date: string; nomenclature: string; quantity: number }> = await prisma.$queryRawUnsafe(
    `SELECT id, date, nomenclature, quantity FROM "ShopArrival" WHERE date BETWEEN '2025-09-15' AND '2025-09-19' ORDER BY id`,
  )
  const first = rows.filter((r) => r.id < 7500)
  const second = rows.filter((r) => r.id >= 7500)
  const used = new Set<number>()
  const pairs: Array<{ keep: number; drop: number }> = []
  const unmatched: number[] = []
  const key = (s: string) => s.trim().toLowerCase()
  for (const b of second) {
    const twin =
      first.find((a) => !used.has(a.id) && a.date === b.date && key(a.nomenclature) === key(b.nomenclature) && a.quantity === b.quantity) ||
      (b.quantity === 0 ? first.find((a) => !used.has(a.id) && a.date === b.date && key(a.nomenclature) === key(b.nomenclature)) : undefined)
    if (twin) {
      used.add(twin.id)
      pairs.push({ keep: twin.id, drop: b.id })
    } else unmatched.push(b.id)
  }
  return { pairs, unmatched, secondCount: second.length }
}

async function main() {
  const arrivals = await planArrivalDuplicates()
  const dropProductIds = Object.values(PRODUCT_MERGES).flat()
  const productRows = await prisma.product.findMany({ where: { id: { in: [...dropProductIds, ...Object.keys(PRODUCT_MERGES).map(Number)] } } })
  const missing = [...dropProductIds, ...Object.keys(PRODUCT_MERGES).map(Number)].filter((id) => !productRows.some((p) => p.id === id))
  const supplierRows = await prisma.supplier.findMany({ where: { id: { in: SUPPLIER_MERGES.flatMap((m) => [m.keep, m.drop]) } } })
  const nullWh = await prisma.inventoryBatch.count({ where: { warehouseId: null } })
  const rawWh = await prisma.warehouse.findFirst({ where: { type: 'RAW' }, orderBy: { id: 'asc' } })

  console.log('A. ShopArrival duplicate rows to delete:', arrivals.pairs.length, 'of', arrivals.secondCount, 'unmatched (kept):', arrivals.unmatched)
  console.log('B. Product variants to merge:', dropProductIds.length, missing.length ? `MISSING ids: ${missing}` : '')
  for (const [keep, drops] of Object.entries(PRODUCT_MERGES)) {
    const n = (id: number) => productRows.find((p) => p.id === id)?.name
    console.log(`   #${keep} "${n(Number(keep))}" <- ${drops.map((d) => `#${d} "${n(d)}"`).join(', ')}`)
  }
  console.log('C. Supplier merges:', SUPPLIER_MERGES.map((m) => `${supplierRows.find((s) => s.id === m.keep)?.name} <- ${supplierRows.find((s) => s.id === m.drop)?.name}`).join('; '))
  console.log(`D. InventoryBatch without warehouse: ${nullWh} -> warehouse #${rawWh?.id} "${rawWh?.name}"`)

  if (missing.length || supplierRows.length !== SUPPLIER_MERGES.length * 2 || !rawWh) throw new Error('Plan does not match DB state; aborting.')
  if (!APPLY) {
    console.log('\nDry run only. Re-run with --apply.')
    return
  }

  const productCols = await columnsLike(prisma, '%productid', ['outputProductId', 'inputProductId'])
  const supplierCols = await columnsLike(prisma, '%supplierid')
  const allDropProducts = productRows.filter((p) => dropProductIds.includes(p.id))
  const backup = {
    createdAt: new Date().toISOString(),
    shopArrivals: await prisma.shopArrival.findMany({ where: { id: { in: arrivals.pairs.map((p) => p.drop) } } }),
    products: allDropProducts,
    suppliers: supplierRows,
    productRefs: {} as Record<string, unknown[]>,
    supplierRefs: {} as Record<string, unknown[]>,
    batchesWithoutWarehouse: await prisma.inventoryBatch.findMany({ where: { warehouseId: null }, select: { id: true } }),
  }
  for (const c of productCols) {
    backup.productRefs[`${c.table}.${c.column}`] = await prisma.$queryRawUnsafe(
      `SELECT id, "${c.column}" AS ref FROM "${c.table}" WHERE "${c.column}" = ANY($1::int[])`, dropProductIds)
  }
  const dropSupplierIds = SUPPLIER_MERGES.map((m) => m.drop)
  for (const c of supplierCols) {
    backup.supplierRefs[`${c.table}.${c.column}`] = await prisma.$queryRawUnsafe(
      `SELECT id, "${c.column}" AS ref FROM "${c.table}" WHERE "${c.column}" = ANY($1::int[])`, dropSupplierIds)
  }
  const dir = path.join(process.cwd(), 'data', 'backups')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `db-cleanup-${backup.createdAt.replace(/[:.]/g, '-')}.json`)
  fs.writeFileSync(file, JSON.stringify(backup, null, 2), 'utf-8')
  console.log('Backup written:', file)

  const result = await prisma.$transaction(
    async (tx) => {
      const out: Record<string, number> = {}
      out.arrivalsDeleted = (await tx.shopArrival.deleteMany({ where: { id: { in: arrivals.pairs.map((p) => p.drop) } } })).count

      let repointed = 0
      for (const [keep, drops] of Object.entries(PRODUCT_MERGES)) {
        for (const c of productCols) {
          repointed += await tx.$executeRawUnsafe(
            `UPDATE "${c.table}" SET "${c.column}" = $1 WHERE "${c.column}" = ANY($2::int[])`, Number(keep), drops)
        }
      }
      out.productRefsRepointed = repointed
      out.productsDeleted = (await tx.product.deleteMany({ where: { id: { in: dropProductIds } } })).count
      if (out.productsDeleted !== dropProductIds.length) throw new Error('Unexpected product delete count')

      let supRepointed = 0
      for (const m of SUPPLIER_MERGES) {
        for (const c of supplierCols) {
          supRepointed += await tx.$executeRawUnsafe(`UPDATE "${c.table}" SET "${c.column}" = $1 WHERE "${c.column}" = $2`, m.keep, m.drop)
        }
        const dropRow = supplierRows.find((s) => s.id === m.drop)!
        await tx.supplier.update({ where: { id: m.keep }, data: { shortName: dropRow.name } })
        await tx.supplier.delete({ where: { id: m.drop } })
      }
      out.supplierRefsRepointed = supRepointed
      out.suppliersDeleted = SUPPLIER_MERGES.length

      out.batchesWarehouseSet = (await tx.inventoryBatch.updateMany({ where: { warehouseId: null }, data: { warehouseId: rawWh.id } })).count
      return out
    },
    { timeout: 120_000 },
  )
  console.log('Applied:', result)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
