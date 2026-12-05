/**
 * Removes duplicate Product catalogue rows created by the old fifoSync bug
 * (inactive auto-created products were not seen, so every sync re-created them).
 *
 * Safety rules:
 *  - Groups by normalized name + unit + type (different unit/type is never merged).
 *  - Keeps exactly one row per group: the referenced one, else the active one, else the lowest id.
 *  - A group with more than one referenced or active row is SKIPPED (needs business decision).
 *  - Only rows with ZERO references in every productId column are deleted. Nothing is re-pointed.
 *  - References are re-checked inside the same transaction right before deletion.
 *  - A JSON backup of every deleted row is written before anything is deleted.
 *
 * Usage:
 *   npx tsx scripts/dedupe-products.ts            # dry run (read-only report)
 *   npx tsx scripts/dedupe-products.ts --apply    # delete duplicates
 */
import fs from 'node:fs'
import path from 'node:path'
import { PrismaClient } from '@prisma/client'
import { normalizeProductNameKey } from '../src/lib/fifoSync'

const prisma = new PrismaClient()
const APPLY = process.argv.includes('--apply')

async function productIdColumns(): Promise<Array<{ table: string; column: string }>> {
  const rows: Array<{ table_name: string; column_name: string }> = await prisma.$queryRawUnsafe(`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name <> 'Product'
      AND (column_name ILIKE '%productid' OR column_name IN ('outputProductId', 'inputProductId'))`)
  const seen = new Set<string>()
  return rows
    .map((r) => ({ table: r.table_name, column: r.column_name }))
    .filter((r) => !seen.has(`${r.table}.${r.column}`) && seen.add(`${r.table}.${r.column}`))
}

async function referenceCounts(
  db: Pick<PrismaClient, '$queryRawUnsafe'>,
  cols: Array<{ table: string; column: string }>,
): Promise<Map<number, number>> {
  const refs = new Map<number, number>()
  for (const { table, column } of cols) {
    const rows: Array<{ id: number; c: number }> = await db.$queryRawUnsafe(
      `SELECT "${column}" AS id, COUNT(*)::int AS c FROM "${table}" WHERE "${column}" IS NOT NULL GROUP BY 1`,
    )
    for (const r of rows) refs.set(Number(r.id), (refs.get(Number(r.id)) || 0) + r.c)
  }
  return refs
}

async function main() {
  const cols = await productIdColumns()
  console.log(`productId columns checked (${cols.length}):`, cols.map((c) => `${c.table}.${c.column}`).join(', '))

  const products = await prisma.product.findMany({ orderBy: { id: 'asc' } })
  const refs = await referenceCounts(prisma, cols)

  const groups = new Map<string, typeof products>()
  for (const p of products) {
    const key = `${normalizeProductNameKey(p.name)}|${p.unit}|${p.type}`
    groups.set(key, [...(groups.get(key) || []), p])
  }

  const toDelete: typeof products = []
  const skipped: string[] = []
  for (const [key, rows] of groups) {
    if (rows.length < 2) continue
    const referenced = rows.filter((r) => (refs.get(r.id) || 0) > 0)
    const active = rows.filter((r) => r.isActive)
    if (referenced.length > 1 || active.length > 1 || (referenced.length === 1 && active.length === 1 && referenced[0].id !== active[0].id)) {
      skipped.push(`${key} -> ids ${rows.map((r) => r.id).join(',')} (referenced: ${referenced.map((r) => r.id).join(',') || '-'}, active: ${active.map((r) => r.id).join(',') || '-'})`)
      continue
    }
    const keeper = referenced[0] || active[0] || rows[0]
    toDelete.push(...rows.filter((r) => r.id !== keeper.id))
  }

  const remaining = products.length - toDelete.length
  console.log({ totalProducts: products.length, duplicateRowsToDelete: toDelete.length, productsAfter: remaining, skippedGroups: skipped.length })
  if (skipped.length) console.log('SKIPPED (manual decision needed):\n  ' + skipped.join('\n  '))

  if (!APPLY) {
    console.log('\nDry run only. Re-run with --apply to delete.')
    return
  }
  if (toDelete.length === 0) return

  const backupDir = path.join(process.cwd(), 'data', 'backups')
  fs.mkdirSync(backupDir, { recursive: true })
  const backupFile = path.join(backupDir, `product-duplicates-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  fs.writeFileSync(backupFile, JSON.stringify(toDelete, null, 2), 'utf-8')
  console.log('Backup written:', backupFile)

  const ids = toDelete.map((p) => p.id)
  const deleted = await prisma.$transaction(
    async (tx) => {
      const fresh = await referenceCounts(tx, cols)
      const nowReferenced = ids.filter((id) => (fresh.get(id) || 0) > 0)
      if (nowReferenced.length) throw new Error(`Aborted: rows became referenced: ${nowReferenced.join(',')}`)
      const res = await tx.product.deleteMany({ where: { id: { in: ids }, isActive: false } })
      if (res.count !== ids.length) throw new Error(`Aborted: expected ${ids.length} deletions, got ${res.count}`)
      return res.count
    },
    { timeout: 120_000 },
  )
  console.log(`Deleted ${deleted} duplicate products. Products now: ${await prisma.product.count()}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
