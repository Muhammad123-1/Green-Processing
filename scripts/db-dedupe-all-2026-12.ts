/**
 * Second (complete) duplicate cleanup, 2026-12.
 *
 *  A. IncomingRawMaterialAct: acts auto-generated from ShopArrival ("... avtomatik shakllantirilgan
 *     sifat akti") that duplicate a real imported act (same date + product + warehouseKg) are deleted.
 *     Auto acts with no real counterpart are kept (they are the only act for that receipt).
 *  B. ShopArrival: rows the source workbook (ПРИХОД sheet) has only once: #6994, #7078.
 *  C. Product: remaining spelling variants merged (references re-pointed), test garbage deleted.
 *  D. Supplier: remaining legal-form / spelling variants merged; extra supplier-portal users removed.
 *
 * Usage:  npx tsx scripts/db-dedupe-all-2026-12.ts [--apply]
 */
import fs from 'node:fs'
import path from 'node:path'
import { Prisma, PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const APPLY = process.argv.includes('--apply')

const ARRIVAL_DUPLICATES = [6994, 7078]
const PRODUCT_MERGES: Record<number, number[]> = {
  246: [244], // гофра каробка <- karobka
  278: [297, 302], // пакеты 30х35 <- Пакеты вакуум 30х35, Полиэтиленовые пакеты вакуум 30*35
  248: [303], // Туз <- Соль йодированная
  230: [228], // Салат Айсберг <- Ayzbetg (typo)
}
const PRODUCT_DELETE = [300] // "dxgcgvjbhkl" test record
const SUPPLIER_MERGES = [
  { keep: 58, drop: 7 }, // FARMIX <- MCHJ FARMIX
  { keep: 20, drop: 110 }, // nazarov 22 <- NAZAROV 22 MCHJ
  { keep: 41, drop: 111 }, // ECO-GROW <- ECO-GROW MAS'ULIYATI CHEKLANGAN JAMIYAT
  { keep: 96, drop: 84 }, // SELEN LUX <- OOO SELEN LUX
]

const AUTO_ACT_MARK = 'avtomatik shakllantirilgan'
type Tx = Prisma.TransactionClient | PrismaClient

async function columnsLike(db: Tx, pattern: string, extra: string[] = []) {
  const rows: Array<{ table_name: string; column_name: string }> = await db.$queryRawUnsafe(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema='public' AND (column_name ILIKE $1 OR column_name = ANY($2::text[]))`,
    pattern,
    extra,
  )
  return rows.map((r) => ({ table: r.table_name, column: r.column_name }))
}

async function planActs() {
  const acts = await prisma.incomingRawMaterialAct.findMany({
    select: { id: true, actDate: true, productName: true, warehouseKg: true, notes: true },
  })
  const isAuto = (a: { notes: string | null }) => String(a.notes || '').includes(AUTO_ACT_MARK)
  const groups = new Map<string, typeof acts>()
  for (const a of acts) {
    if (a.warehouseKg == null) continue
    const k = `${a.actDate}|${String(a.productName).trim().toUpperCase()}|${a.warehouseKg}`
    groups.set(k, [...(groups.get(k) || []), a])
  }
  const drop: number[] = []
  for (const g of groups.values()) {
    if (g.length < 2 || !g.some((a) => !isAuto(a))) continue
    for (const a of g) if (isAuto(a)) drop.push(a.id)
  }
  return drop
}

async function planUsers(supplierIdsAfterMerge: Map<number, number>) {
  const users = await prisma.user.findMany({ where: { role: 'SUPPLIER', supplierId: { not: null } }, orderBy: { id: 'asc' } })
  const bySupplier = new Map<number, typeof users>()
  for (const u of users) {
    const sid = supplierIdsAfterMerge.get(u.supplierId!) ?? u.supplierId!
    bySupplier.set(sid, [...(bySupplier.get(sid) || []), u])
  }
  const drop: Array<{ id: number; username: string; keepId: number }> = []
  for (const [sid, list] of bySupplier) {
    if (list.length < 2) continue
    // keep the account originally created for the surviving supplier, else the oldest
    const keep = list.find((u) => u.supplierId === sid) || list[0]
    for (const u of list) if (u.id !== keep.id) drop.push({ id: u.id, username: u.username, keepId: keep.id })
  }
  return drop
}

async function main() {
  const actDrop = await planActs()
  const arrivals = await prisma.shopArrival.findMany({ where: { id: { in: ARRIVAL_DUPLICATES } } })
  const mergeIds = [...Object.keys(PRODUCT_MERGES).map(Number), ...Object.values(PRODUCT_MERGES).flat(), ...PRODUCT_DELETE]
  const products = await prisma.product.findMany({ where: { id: { in: mergeIds } } })
  const suppliers = await prisma.supplier.findMany({ where: { id: { in: SUPPLIER_MERGES.flatMap((m) => [m.keep, m.drop]) } } })
  const supplierRemap = new Map(SUPPLIER_MERGES.map((m) => [m.drop, m.keep]))
  const userDrop = await planUsers(supplierRemap)

  const name = (id: number) => products.find((p) => p.id === id)?.name
  console.log(`A. Auto-generated duplicate acts to delete: ${actDrop.length}`)
  console.log(`B. ShopArrival duplicates: ${arrivals.map((a) => `#${a.id} ${a.date} ${a.nomenclature} ${a.quantity}`).join('; ')}`)
  console.log('C. Products:')
  for (const [k, v] of Object.entries(PRODUCT_MERGES)) console.log(`   #${k} "${name(+k)}" <- ${v.map((d) => `#${d} "${name(d)}"`).join(', ')}`)
  console.log(`   delete: ${PRODUCT_DELETE.map((d) => `#${d} "${name(d)}"`).join(', ')}`)
  console.log('D. Suppliers:', SUPPLIER_MERGES.map((m) => `${suppliers.find((s) => s.id === m.keep)?.name} <- ${suppliers.find((s) => s.id === m.drop)?.name}`).join('; '))
  console.log('   supplier users to delete:', userDrop.map((u) => `#${u.id} @${u.username} (keep #${u.keepId})`).join(', ') || '-')

  const missing = mergeIds.filter((id) => !products.some((p) => p.id === id))
  if (missing.length || suppliers.length !== SUPPLIER_MERGES.length * 2 || arrivals.length !== ARRIVAL_DUPLICATES.length)
    throw new Error(`Plan does not match DB state (missing products: ${missing}); aborting.`)
  if (!APPLY) return console.log('\nDry run only. Re-run with --apply.')

  const productCols = await columnsLike(prisma, '%productid', ['outputProductId', 'inputProductId'])
  const supplierCols = await columnsLike(prisma, '%supplierid')
  const userCols = await columnsLike(prisma, '%userid', ['reportedById', 'assignedToId', 'inspectorId', 'updatedById', 'createdById'])
  const dropProducts = [...Object.values(PRODUCT_MERGES).flat(), ...PRODUCT_DELETE]

  const backup: Record<string, unknown> = {
    createdAt: new Date().toISOString(),
    acts: await prisma.incomingRawMaterialAct.findMany({ where: { id: { in: actDrop } } }),
    shopArrivals: arrivals,
    products: products.filter((p) => dropProducts.includes(p.id)),
    suppliers,
    users: await prisma.user.findMany({ where: { id: { in: userDrop.map((u) => u.id) } } }),
  }
  const dir = path.join(process.cwd(), 'data', 'backups')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `db-dedupe-all-${String(backup.createdAt).replace(/[:.]/g, '-')}.json`)
  fs.writeFileSync(file, JSON.stringify(backup, null, 2), 'utf-8')
  console.log('Backup written:', file)

  const out = await prisma.$transaction(
    async (tx) => {
      const r: Record<string, number> = {}
      r.actImagesRepointed = 0
      r.actsDeleted = (await tx.incomingRawMaterialAct.deleteMany({ where: { id: { in: actDrop } } })).count
      r.arrivalsDeleted = (await tx.shopArrival.deleteMany({ where: { id: { in: ARRIVAL_DUPLICATES } } })).count

      let refs = 0
      for (const [keep, drops] of Object.entries(PRODUCT_MERGES))
        for (const c of productCols)
          refs += await tx.$executeRawUnsafe(`UPDATE "${c.table}" SET "${c.column}" = $1 WHERE "${c.column}" = ANY($2::int[])`, Number(keep), drops)
      for (const c of productCols) {
        const n: Array<{ n: number }> = await tx.$queryRawUnsafe(`SELECT COUNT(*)::int n FROM "${c.table}" WHERE "${c.column}" = ANY($1::int[])`, PRODUCT_DELETE)
        if (n[0].n > 0) throw new Error(`Product ${PRODUCT_DELETE} is referenced by ${c.table}.${c.column}; aborting.`)
      }
      r.productRefsRepointed = refs
      r.productsDeleted = (await tx.product.deleteMany({ where: { id: { in: dropProducts } } })).count

      let sref = 0
      for (const m of SUPPLIER_MERGES) {
        for (const c of supplierCols) sref += await tx.$executeRawUnsafe(`UPDATE "${c.table}" SET "${c.column}" = $1 WHERE "${c.column}" = $2`, m.keep, m.drop)
        const keep = suppliers.find((s) => s.id === m.keep)!
        const drop = suppliers.find((s) => s.id === m.drop)!
        // keep the variant spelling as an alias for name lookups, unless an alias is already stored
        if (!keep.shortName || keep.shortName === keep.name) await tx.supplier.update({ where: { id: m.keep }, data: { shortName: drop.name } })
        await tx.supplier.delete({ where: { id: m.drop } })
      }
      r.supplierRefsRepointed = sref
      r.suppliersDeleted = SUPPLIER_MERGES.length

      let uref = 0
      for (const u of userDrop)
        for (const c of userCols) uref += await tx.$executeRawUnsafe(`UPDATE "${c.table}" SET "${c.column}" = $1 WHERE "${c.column}" = $2`, u.keepId, u.id)
      r.userRefsRepointed = uref
      r.usersDeleted = (await tx.user.deleteMany({ where: { id: { in: userDrop.map((u) => u.id) } } })).count
      return r
    },
    { timeout: 180_000 },
  )
  console.log('Applied:', out)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
