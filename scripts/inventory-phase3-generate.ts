import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadAuditSource } from './inventory-audit-source'
import { runHistoricalBackfillDryRun } from '../src/lib/ledger/backfillDryRun'
import { CANONICAL_PRODUCT_REGISTRY } from '../src/lib/ledger/productMapping'
import { KNOWN_WAREHOUSES } from '../src/lib/ledger/warehouseMapping'
import { runShadowComparison } from '../src/lib/ledger/shadowCalculator'

const outdir = join(process.cwd(), 'docs', 'inventory-phase3')
const save = (name: string, value: unknown) => writeFileSync(join(outdir, name), JSON.stringify(value, null, 2))

async function main() {
  console.log('--- ERP Inventory Phase 3 Evidence Generation Started ---')
  mkdirSync(outdir, { recursive: true })

  console.log('1. Loading database audit source (READ ONLY)...')
  const source = await loadAuditSource()

  console.log('2. Running Historical Backfill Dry-Run...')
  const dryRun = runHistoricalBackfillDryRun(source)
  save('backfill-dryrun.json', dryRun)
  console.log(`   -> Total analyzed: ${dryRun.summary.totalAnalyzed}, Ready: ${dryRun.summary.classificationCounts.READY}, Attention: ${dryRun.summary.totalDuplicateCandidateCount + dryRun.summary.totalUnapprovedCount}`)

  console.log('3. Exporting Product Mapping Matrix...')
  save('product-mapping.json', CANONICAL_PRODUCT_REGISTRY)

  console.log('4. Exporting Warehouse Mapping Matrix...')
  save('warehouse-mapping.json', KNOWN_WAREHOUSES)

  console.log('5. Running Shadow Comparison across periods...')
  const shadowToday = runShadowComparison(source, 'today')
  const shadowMonth = runShadowComparison(source, 'month')
  const shadowYear = runShadowComparison(source, 'year')
  save('shadow-comparison.json', {
    today: shadowToday,
    month: shadowMonth,
    year: shadowYear
  })

  console.log('--- Phase 3 Evidence Generation Complete. Files saved to docs/inventory-phase3/ ---')
}

main().catch(err => {
  console.error('Phase 3 Generation error:', err)
  process.exit(1)
})
