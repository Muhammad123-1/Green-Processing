/**
 * ERP Inventory — Phase 4: Critical Fixes, Data Governance & Production Readiness Test Suite
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { UnifiedLedgerStore } from '../src/lib/ledger/ledgerEngine'
import { calculateFifoForProduct } from '../src/lib/ledger/fifoLedgerEngine'
import {
  resolveCanonicalProduct,
  CATALOG_PRODUCT_AUDIT_MATRIX,
  CANONICAL_PRODUCT_REGISTRY
} from '../src/lib/ledger/productMapping'
import { runHistoricalBackfillDryRun } from '../src/lib/ledger/backfillDryRun'
import { loadAuditSource } from './inventory-audit-source'
import { syncInventoryBatchesFromDailyBalances } from '../src/lib/fifoSync'

test('Phase 4: Critical Fixes & Production Readiness Suite', async (t) => {

  await t.test('1. Product Identity: Finished goods (216, 217) are strictly EXCLUDED from raw material ledger', () => {
    const prod216 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 216)
    const prod217 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 217)

    assert.ok(prod216, 'Product 216 must exist in audit matrix')
    assert.ok(prod217, 'Product 217 must exist in audit matrix')

    assert.equal(prod216.productType, 'FINISHED_GOOD')
    assert.equal(prod217.productType, 'FINISHED_GOOD')
    assert.equal(prod216.mappingStatus, 'EXCLUDED')
    assert.equal(prod217.mappingStatus, 'EXCLUDED')

    // Canonical resolution for raw tomato must resolve to raw_tomato, never fg_tomat
    const rawTomato = resolveCanonicalProduct('Томат')
    assert.ok(rawTomato)
    assert.equal(rawTomato.canonicalId, 'tomato')
    assert.equal(rawTomato.isRawMaterial, true)
    assert.equal(rawTomato.inventoryIdentity, 'raw_tomato')
    assert.equal(rawTomato.productFamily, 'family_tomato')
  })

  await t.test('2. Product Identity: Competing raw tomato and iceberg catalog IDs stay unmerged', () => {
    const prod226 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 226)
    const prod229 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 229)

    assert.equal(prod226?.mappingStatus, 'CONFLICT')
    assert.equal(prod229?.mappingStatus, 'VERIFIED')
    assert.notEqual(prod226?.inventoryIdentity, prod229?.inventoryIdentity)

    const prod227 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 227)
    const prod228 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 228)
    const prod230 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 230)
    const prod299 = CATALOG_PRODUCT_AUDIT_MATRIX.find(p => p.productId === 299)

    assert.equal(prod227?.mappingStatus, 'CONFLICT')
    assert.equal(prod228?.mappingStatus, 'CONFLICT')
    assert.equal(prod299?.mappingStatus, 'REQUIRES_APPROVAL')
    assert.equal(prod230?.mappingStatus, 'VERIFIED')

    assert.notEqual(prod230?.inventoryIdentity, prod299?.inventoryIdentity)
  })

  await t.test('3. Accounting Math: Strict partitioning where sum(primaryStatusCounts) === totalCandidateMovements', async () => {
    const source = await loadAuditSource()
    const dryRun = runHistoricalBackfillDryRun(source)

    const counts = dryRun.summary.primaryStatusCounts
    const totalPartitioned = counts.READY + counts.REQUIRES_REVIEW + counts.BLOCKED + counts.EXCLUDED
    const totalMovements = dryRun.summary.totalCandidateMovements

    assert.equal(totalPartitioned, totalMovements, 'Sum of mutually exclusive primary statuses must exactly match candidate movements')
    assert.equal(totalMovements, source.arrivals.length + source.expenses.length)
  })

  // Cached snapshot (scripts/.audit-source-cache.json). Arrivals with no supplier written are matched to acts
  // by date + product + batch + exact qty; 47 of them hit several identical acts and stay AMBIGUOUS_COST (no price).
  await t.test('4. Reconciliation: ambiguous receipts split into 8 duplicates + 62 ambiguous costs', async () => {
    const source = await loadAuditSource()
    const dryRun = runHistoricalBackfillDryRun(source)

    const recon = dryRun.summary.phase2AmbiguousReceiptsReconciliation
    assert.equal(recon.duplicateSignatureReceipts, 8)
    assert.equal(recon.multipleOrInvalidPriceActsReceipts, 62)
    assert.equal(recon.totalAmbiguousReceipts, 70)
  })

  await t.test('5. Zero Double-Counting: White cabbage discrepancy is exactly 12 days and 678.7 kg', async () => {
    const source = await loadAuditSource()
    const dryRun = runHistoricalBackfillDryRun(source)

    const cabbage = dryRun.summary.cabbageDiscrepancyAnalysis
    assert.equal(cabbage.affectedDaysCount, 12)
    assert.equal(cabbage.totalDiscrepancyKg, 678.7)
    assert.equal(dryRun.summary.issueFlagCounts.BALANCE_MISMATCH, 12)
  })

  await t.test('6. FIFO Cost Integrity: Stocktake surplus unit cost is strictly null (no fallback to last known price)', () => {
    const store = new UnifiedLedgerStore()

    // 1. Regular receipt with price 10,000
    store.postEntry({
      productId: 233,
      canonicalProductId: 'cabbage',
      productName: 'Капуста белокачанная',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 500,
      unit: 'kg',
      unitCost: 10000,
      sourceDocType: 'ShopArrival',
      sourceDocId: 'ARR_CAB_1',
      effectiveDate: '2026-11-01',
      userId: 'user-1',
      userName: 'Sklad mudiri',
      idempotencyKey: 'ARR_CAB_1'
    })

    // 2. Stocktake surplus without verified cost
    store.postEntry({
      productId: 233,
      canonicalProductId: 'cabbage',
      productName: 'Капуста белокачанная',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'INVENTORY_ADJUSTMENT',
      quantity: 50,
      unit: 'kg',
      unitCost: null, // Unverified surplus
      sourceDocType: 'InventoryStocktake',
      sourceDocId: 'ST_001',
      effectiveDate: '2026-11-05',
      userId: 'user-1',
      userName: 'Komissiya raisi',
      idempotencyKey: 'ST_SURPLUS_1'
    })

    const entries = store.getEntriesForProduct('cabbage')
    const fifo = calculateFifoForProduct(entries, 'cabbage')

    assert.equal(fifo.totalRemainingQuantity, 550)
    assert.equal(fifo.hasUnverifiedCosts, true)
    // Honest null: ombor qiymati soxtalashtirilmaydi, oxirgi narx (10,000) ga fallback qilinmaydi!
    assert.equal(fifo.totalInventoryValue, null)
    assert.equal(fifo.weightedAverageUnitCost, null)
  })

  await t.test('7. FIFO Reversal: Exact lot allocation restoration on issue reversal (Storno)', () => {
    const store = new UnifiedLedgerStore()

    // Receipt Lot 1: 100 kg @ 10,000
    store.postEntry({
      productId: 235,
      canonicalProductId: 'carrot',
      productName: 'Морковь',
      warehouseId: 1,
      warehouseName: 'Asosiy Ombor',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 100,
      unit: 'kg',
      unitCost: 10000,
      sourceDocType: 'ShopArrival',
      sourceDocId: 'ARR_CAR_1',
      effectiveDate: '2026-11-10',
      userId: 'user-1',
      userName: 'Sklad',
      idempotencyKey: 'CAR_1'
    })

    // Receipt Lot 2: 100 kg @ 12,000
    store.postEntry({
      productId: 235,
      canonicalProductId: 'carrot',
      productName: 'Морковь',
      warehouseId: 1,
      warehouseName: 'Asosiy Ombor',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 100,
      unit: 'kg',
      unitCost: 12000,
      sourceDocType: 'ShopArrival',
      sourceDocId: 'ARR_CAR_2',
      effectiveDate: '2026-11-12',
      userId: 'user-1',
      userName: 'Sklad',
      idempotencyKey: 'CAR_2'
    })

    // Issue: 150 kg (consumes 100 kg from Lot 1, and 50 kg from Lot 2)
    const issueResult = store.postEntry({
      productId: 235,
      canonicalProductId: 'carrot',
      productName: 'Морковь',
      warehouseId: 1,
      warehouseName: 'Asosiy Ombor',
      movementType: 'PRODUCTION_ISSUE',
      quantity: 150,
      unit: 'kg',
      sourceDocType: 'ShopExpense',
      sourceDocId: 'EXP_CAR_1',
      effectiveDate: '2026-11-15',
      userId: 'user-2',
      userName: 'Sex',
      idempotencyKey: 'EXP_CAR_1'
    })
    assert.ok(issueResult.entry)

    let fifo = calculateFifoForProduct(store.getEntriesForProduct('carrot'), 'carrot')
    assert.equal(fifo.totalRemainingQuantity, 50)
    assert.equal(fifo.activeLots[0].remainingQuantity, 50)
    assert.equal(fifo.activeLots[0].verifiedUnitCost, 12000)

    // Reverse the issue (Storno)
    const revResult = store.reverseEntry({
      targetEntryId: issueResult.entry.id,
      reason: 'Texnologik xato sababli bekor qilindi',
      userId: 'user-2',
      userName: 'Sex',
      effectiveDate: '2026-11-16'
    })
    assert.equal(revResult.success, true)

    // Re-run FIFO: Lot 1 and Lot 2 must be restored to their exact original quantities!
    fifo = calculateFifoForProduct(store.getEntriesForProduct('carrot'), 'carrot')
    assert.equal(fifo.totalRemainingQuantity, 200)
    assert.equal(fifo.activeLots.length, 2)
    assert.equal(fifo.activeLots[0].remainingQuantity, 100)
    assert.equal(fifo.activeLots[0].verifiedUnitCost, 10000)
    assert.equal(fifo.activeLots[1].remainingQuantity, 100)
    assert.equal(fifo.activeLots[1].verifiedUnitCost, 12000)
    assert.equal(fifo.totalInventoryValue, 100 * 10000 + 100 * 12000)
  })

  await t.test('8. Compound Source Uniqueness: Rejects duplicate source line postings', () => {
    const store = new UnifiedLedgerStore()

    const input1 = {
      productId: 230,
      canonicalProductId: 'aysberg',
      productName: 'Салат Айсберг',
      warehouseId: 1,
      warehouseName: 'Asosiy Ombor',
      movementType: 'PURCHASE_RECEIPT' as const,
      quantity: 300,
      unit: 'kg',
      sourceDocType: 'ShopArrival',
      sourceDocId: 'ARR_9999',
      effectiveDate: '2026-11-20',
      userId: 'user-1',
      userName: 'Sklad',
      idempotencyKey: 'KEY_A'
    }

    const res1 = store.postEntry(input1)
    assert.equal(res1.success, true)

    // Attempting to post the same source line with a different idempotency key
    const input2 = {
      ...input1,
      idempotencyKey: 'KEY_B'
    }
    const res2 = store.postEntry(input2)
    assert.equal(res2.success, false)
    assert.equal(res2.errorCode, 'CONCURRENCY_CONFLICT')
  })

  await t.test('9. Production Safety: Unapproved migration proposal is safely isolated from prisma/migrations', () => {
    const migrationsDir = path.resolve(__dirname, '../prisma/migrations')
    const proposalsDir = path.resolve(__dirname, '../prisma/proposals')

    const migrations = fs.readdirSync(migrationsDir)
    assert.equal(
      migrations.includes('phase3_proposal'),
      false,
      'phase3_proposal MUST NOT be inside prisma/migrations (would run in CI/CD)'
    )

    const proposals = fs.readdirSync(proposalsDir)
    assert.equal(
      proposals.includes('phase3_proposal'),
      true,
      'phase3_proposal MUST be safely parked in prisma/proposals/'
    )
  })

  await t.test('10. Legacy fifoSync Guard: Overwrites are blocked when INVENTORY_LEDGER_MODE=ledger', async () => {
    const prevMode = process.env.INVENTORY_LEDGER_MODE
    try {
      process.env.INVENTORY_LEDGER_MODE = 'ledger'
      const result = await syncInventoryBatchesFromDailyBalances()
      assert.equal(result.success, true)
      assert.equal((result as any).skipped, true)
      assert.equal((result as any).mode, 'ledger')
    } finally {
      process.env.INVENTORY_LEDGER_MODE = prevMode
    }
  })

  await t.test('11. Non-Destructive Rollback: Rollback plan contains zero DROP TABLE CASCADE or TRUNCATE', () => {
    const safetyArtifactPath = path.resolve(__dirname, '../docs/inventory-phase4/production-safety-check.json')
    assert.ok(fs.existsSync(safetyArtifactPath))
    const safety = JSON.parse(fs.readFileSync(safetyArtifactPath, 'utf-8'))

    assert.equal(safety.rollbackStrategy.isDestructive, false)
    assert.equal(safety.rollbackStrategy.usesDropTable, false)
    assert.equal(safety.rollbackStrategy.usesTruncate, false)
  })

  await t.test('12. Production Readiness Verdict: WAITING_FOR_BUSINESS_APPROVAL is formally assigned', () => {
    const safetyArtifactPath = path.resolve(__dirname, '../docs/inventory-phase4/production-safety-check.json')
    const safety = JSON.parse(fs.readFileSync(safetyArtifactPath, 'utf-8'))

    assert.equal(
      safety.finalProductionReadinessVerdict.verdict,
      'WAITING_FOR_BUSINESS_APPROVAL'
    )
  })
})
