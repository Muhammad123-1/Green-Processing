import test from 'node:test'
import assert from 'node:assert/strict'
import { UnifiedLedgerStore } from '../src/lib/ledger/ledgerEngine'
import { calculateFifoForProduct } from '../src/lib/ledger/fifoLedgerEngine'
import { resolveCanonicalProduct, CANONICAL_PRODUCT_REGISTRY } from '../src/lib/ledger/productMapping'
import { resolveWarehouseForMovement, validateTransferPair } from '../src/lib/ledger/warehouseMapping'
import { runHistoricalBackfillDryRun } from '../src/lib/ledger/backfillDryRun'
import { runShadowComparison } from '../src/lib/ledger/shadowCalculator'
import { loadAuditSource } from './inventory-audit-source'

test('Phase 3 Unified Ledger & FIFO Reliability Suite', async (t) => {

  await t.test('1. Kirim tasdiqlanganda posted ledger harakati yaratiladi', () => {
    const store = new UnifiedLedgerStore()
    const result = store.postEntry({
      productId: 230,
      canonicalProductId: 'aysberg',
      productName: 'Салат Айсберг',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 500,
      unit: 'kg',
      unitCost: 15000,
      sourceDocType: 'ShopArrival',
      sourceDocId: '7001',
      actNumber: 'TTN-101',
      effectiveDate: '2026-11-20',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'RECEIPT_7001'
    })

    assert.equal(result.success, true)
    assert.ok(result.entry)
    assert.equal(result.entry.status, 'POSTED')
    assert.equal(result.entry.quantity, 500)
    assert.equal(result.entry.totalValue, 7500000)
    assert.equal(result.entry.sequenceNumber, 1)
  })

  await t.test('2. Chiqim tasdiqlanganda eng eski partiyadan FIFO allocation amalga oshiriladi', () => {
    const store = new UnifiedLedgerStore()

    // 1-partiya: 2026-11-10 da 300 kg @ 10,000 so'm
    store.postEntry({
      productId: 229,
      canonicalProductId: 'tomato',
      productName: 'Томат',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 300,
      unit: 'kg',
      unitCost: 10000,
      sourceDocType: 'ShopArrival',
      sourceDocId: '8001',
      effectiveDate: '2026-11-10',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'REC_TOM_1'
    })

    // 2-partiya: 2026-11-15 da 200 kg @ 12,000 so'm
    store.postEntry({
      productId: 229,
      canonicalProductId: 'tomato',
      productName: 'Томат',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 200,
      unit: 'kg',
      unitCost: 12000,
      sourceDocType: 'ShopArrival',
      sourceDocId: '8002',
      effectiveDate: '2026-11-15',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'REC_TOM_2'
    })

    // Chiqim: 2026-11-18 da 350 kg (1-partiyadan 300 kg, 2-partiyadan 50 kg ketishi kerak)
    store.postEntry({
      productId: 229,
      canonicalProductId: 'tomato',
      productName: 'Томат',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PRODUCTION_ISSUE',
      quantity: 350,
      unit: 'kg',
      sourceDocType: 'ShopExpense',
      sourceDocId: 'EXP_8001',
      effectiveDate: '2026-11-18',
      userId: 'user-2',
      userName: 'Sex boshlig\'i',
      idempotencyKey: 'ISSUE_TOM_1'
    })

    const entries = store.getEntriesForProduct('tomato')
    const fifo = calculateFifoForProduct(entries, 'tomato')

    assert.equal(fifo.totalRemainingQuantity, 150) // 500 - 350 = 150 kg
    assert.equal(fifo.remainingLotsCount, 1) // 1-partiya to'liq tugagan, faqat 2-partiya qolgan
    assert.equal(fifo.activeLots[0].remainingQuantity, 150)
    assert.equal(fifo.activeLots[0].verifiedUnitCost, 12000)
    assert.equal(fifo.totalInventoryValue, 150 * 12000) // 1,800,000 so'm
    assert.equal(fifo.allocations.length, 2)
    assert.equal(fifo.allocations[0].allocatedQuantity, 300)
    assert.equal(fifo.allocations[0].verifiedUnitCost, 10000)
    assert.equal(fifo.allocations[1].allocatedQuantity, 50)
    assert.equal(fifo.allocations[1].verifiedUnitCost, 12000)
  })

  await t.test('3. Bir xil hujjat takroran yuborilganda Idempotency bloklaydi', () => {
    const store = new UnifiedLedgerStore()
    const input = {
      productId: 233,
      canonicalProductId: 'cabbage',
      productName: 'Капуста белокачанная',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT' as const,
      quantity: 1000,
      unit: 'kg',
      sourceDocType: 'ShopArrival',
      sourceDocId: '9001',
      effectiveDate: '2026-11-20',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'IDEMP_CAB_9001'
    }

    const first = store.postEntry(input)
    assert.equal(first.success, true)

    // Ikkinchi marta ayni key bilan jo'natilganda rad etiladi
    const duplicate = store.postEntry(input)
    assert.equal(duplicate.success, false)
    assert.equal(duplicate.errorCode, 'DUPLICATE_IDEMPOTENCY')
    assert.equal(store.getAllEntries().length, 1)
  })

  await t.test('4. Qoldiq yetarli bo\'lmaganda manfiy qoldiq holati tashxislanadi', () => {
    const store = new UnifiedLedgerStore()
    store.postEntry({
      productId: 234,
      canonicalProductId: 'onion',
      productName: 'лук салатный белый',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 100,
      unit: 'kg',
      unitCost: 5000,
      sourceDocType: 'ShopArrival',
      sourceDocId: '1001',
      effectiveDate: '2026-11-01',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'ONION_IN_1'
    })

    store.postEntry({
      productId: 234,
      canonicalProductId: 'onion',
      productName: 'лук салатный белый',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PRODUCTION_ISSUE',
      quantity: 140, // 100 kg dan 40 kg ko'p
      unit: 'kg',
      sourceDocType: 'ShopExpense',
      sourceDocId: '2001',
      effectiveDate: '2026-11-02',
      userId: 'user-2',
      userName: 'Sex',
      idempotencyKey: 'ONION_OUT_1'
    })

    const fifo = calculateFifoForProduct(store.getEntriesForProduct('onion'), 'onion')
    assert.ok(fifo.diagnostics.length > 0)
    assert.match(fifo.diagnostics[0], /Manfiy qoldiq hosil bo'ldi/)
  })

  await t.test('5. Hujjat bekor qilinganda (Storno/Reversal) asliga tegmasdan teskari yozuv qo\'shiladi', () => {
    const store = new UnifiedLedgerStore()
    const posted = store.postEntry({
      productId: 235,
      canonicalProductId: 'carrot',
      productName: 'Морковь',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 400,
      unit: 'kg',
      unitCost: 8000,
      sourceDocType: 'ShopArrival',
      sourceDocId: 'CARROT_1',
      effectiveDate: '2026-11-05',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'CARROT_REC_1'
    })

    assert.equal(posted.success, true)
    const targetId = posted.entry!.id

    const reversed = store.reverseEntry({
      targetEntryId: targetId,
      reason: 'Yuk mashinasi xato tushirilgan, qaytarildi',
      userId: 'admin-1',
      userName: 'Bosh Auditor',
      effectiveDate: '2026-11-06'
    })

    assert.equal(reversed.success, true)
    assert.equal(reversed.entry!.movementType, 'REVERSAL')
    assert.equal(reversed.entry!.quantity, -400)
    assert.equal(reversed.entry!.reversesEntryId, targetId)

    const original = store.getEntry(targetId)!
    assert.equal(original.status, 'REVERSED')
    assert.equal(original.reversalEntryId, reversed.entry!.id)

    // Bekor qilingan yozuvni ikkinchi marta bekor qilib bo'lmaydi
    const secondReversal = store.reverseEntry({
      targetEntryId: targetId,
      reason: 'Ikkinchi storno',
      userId: 'admin-1',
      userName: 'Bosh Auditor',
      effectiveDate: '2026-11-06'
    })
    assert.equal(secondReversal.success, false)
  })

  await t.test('6. Tannarxi yo\'q (null) partiya mavjud bo\'lsa ombor qiymati soxtalashtirilmaydi (null bo\'ladi)', () => {
    const store = new UnifiedLedgerStore()
    store.postEntry({
      productId: 288,
      canonicalProductId: 'cucumber',
      productName: 'Огурцы свежие',
      warehouseId: 1,
      warehouseName: 'Asosiy Xomashyo Ombori №1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: 250,
      unit: 'kg',
      unitCost: null, // Narx tasdiqlanmagan
      sourceDocType: 'ShopArrival',
      sourceDocId: 'CUC_1',
      effectiveDate: '2026-11-12',
      userId: 'user-1',
      userName: 'Zav. sklad',
      idempotencyKey: 'CUC_IN_NO_PRICE'
    })

    const fifo = calculateFifoForProduct(store.getEntriesForProduct('cucumber'), 'cucumber')
    assert.equal(fifo.totalRemainingQuantity, 250)
    assert.equal(fifo.hasUnverifiedCosts, true)
    assert.equal(fifo.totalInventoryValue, null) // Honest null
    assert.equal(fifo.weightedAverageUnitCost, null)
  })

  await t.test('7. Product Identity Resolution: Aysberg xomashyosi va Aysberg bargi alohida ajratiladi', () => {
    const rawAysberg = resolveCanonicalProduct('Салат Айсберг')
    assert.ok(rawAysberg)
    assert.equal(rawAysberg.canonicalId, 'aysberg')
    assert.equal(rawAysberg.isRawMaterial, true)

    const leafAysberg = resolveCanonicalProduct('Салат Айсберг (лист)')
    assert.ok(leafAysberg)
    assert.equal(leafAysberg.canonicalId, 'aysberg_leaf')
    assert.notEqual(rawAysberg.canonicalId, leafAysberg.canonicalId)
  })

  await t.test('8. Warehouse Resolution: Schema limitation xomashyolarni 100% isbotli emas, balki AMBIGUOUS deb belgilaydi', () => {
    const res = resolveWarehouseForMovement({
      sourceModel: 'ShopArrival',
      sourceId: 555,
      canonicalProductId: 'tomato'
    })
    assert.equal(res.warehouseId, 1)
    assert.equal(res.status, 'AMBIGUOUS') // Honest schema limitation handling
  })

  await t.test('9. Omborlararo transfer dual-leg miqdor tafovutini aniqlaydi', () => {
    const valid = validateTransferPair({ warehouseId: 1, quantity: 50 }, { warehouseId: 2, quantity: 50 })
    assert.equal(valid.valid, true)

    const invalid = validateTransferPair({ warehouseId: 1, quantity: 50 }, { warehouseId: 2, quantity: 47.5 })
    assert.equal(invalid.valid, false)
    assert.equal(invalid.discrepancy, -2.5)
  })

  // Load audit source once for integration tests
  let sharedSource: Awaited<ReturnType<typeof loadAuditSource>> | null = null
  const getSource = async () => {
    if (!sharedSource) {
      sharedSource = await loadAuditSource()
    }
    return sharedSource
  }

  await t.test('10. Historical Backfill Dry-Run: 1,576 kirim va 451 chiqim xavfsiz tahlil qilinadi', async () => {
    const source = await getSource()
    const result = runHistoricalBackfillDryRun(source)

    assert.equal(result.summary.totalAnalyzed, source.arrivals.length + source.expenses.length)
    assert.ok(result.summary.classificationCounts.READY > 1000)
    assert.ok(result.summary.classificationCounts.DUPLICATE_CANDIDATE > 0)
    assert.ok(result.summary.classificationCounts.UNAPPROVED > 0)

    // Oq karam bo'yicha 12 ta kunlik 678.7 kg tafovut to'liq aniqlangan
    assert.equal(result.summary.cabbageDiscrepancyAnalysis.totalDiscrepancyKg, 678.7)
    assert.equal(result.summary.cabbageDiscrepancyAnalysis.affectedDaysCount, 12)
  })

  await t.test('11. Shadow Comparison: Phase 2 va Phase 3 hisob-kitoblari parallel taqqoslanadi', async () => {
    const source = await getSource()
    const comparison = runShadowComparison(source, 'today')

    assert.ok(comparison.items['cabbage'])
    assert.ok(comparison.items['aysberg'])
    assert.ok(comparison.items['tomato'])
    assert.match(comparison.items['cabbage'].explanation, /678\.7 kg/)
  })
})
