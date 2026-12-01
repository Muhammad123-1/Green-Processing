import test from 'node:test'
import assert from 'node:assert/strict'
import {
  evaluateIdempotencyMemory,
  generateCollisionSafeDocNumber,
  hashIdempotencyPayload,
} from '../src/lib/idempotencyGuard'
import { validateDigitalDocTransition } from '../src/lib/digitalDocumentService'
import { extractDeduplicatedPurchaseReceipts } from '../src/lib/priceAnalyticsService'
import { resolveLocalizedProductName } from '../src/lib/productI18n'
import { calculateInventoryReport } from '../src/lib/inventoryReport'
import { resolveReportPeriod } from '../src/lib/reportPeriod'
import {
  calculateIncomingDefectRate,
  calculateProcessBalance,
  calculateWeightedDefectRate,
} from '../src/lib/defectAnalyticsService'
import { GET as syncArrivalsGet } from '../src/app/api/incoming-acts/sync-arrivals/route'
import { DELETE as documentsDelete } from '../src/app/api/documents/route'

// ---------------------------------------------------------------------------
// 1. DUPLICATE PREVENTION, IDEMPOTENCY & COLLISION-SAFE NUMBERS
// ---------------------------------------------------------------------------
test('Idempotency: retry returns original, mutated payload conflicts, collision-safe doc numbers', () => {
  const store = new Map<string, { payloadHash: string; response: unknown }>()
  const payloadA = { b: 2, a: 1, idempotencyKey: 'K1' }
  const payloadAEquivalent = { a: 1, b: 2 } // different key order, canonical hash must match
  const payloadMutated = { a: 1, b: 999 }

  const first = evaluateIdempotencyMemory(store, 'NAK', 'K1', payloadA)
  assert.equal(first.hit, false)
  store.set('NAK::K1', { payloadHash: first.payloadHash, response: { docNumber: 'NAK-IN-1' } })

  const replay = evaluateIdempotencyMemory(store, 'NAK', 'K1', payloadAEquivalent)
  assert.equal(replay.hit, true)
  if (replay.hit) {
    assert.equal(replay.conflict, false)
    assert.deepEqual(replay.response, { docNumber: 'NAK-IN-1' })
  }

  const conflict = evaluateIdempotencyMemory(store, 'NAK', 'K1', payloadMutated)
  assert.equal(conflict.hit, true)
  if (conflict.hit) assert.equal(conflict.conflict, true)

  assert.equal(hashIdempotencyPayload(payloadA), hashIdempotencyPayload(payloadAEquivalent))

  // Parallel collision-safe generation produces unique document numbers
  const generated = new Set<string>()
  for (let i = 0; i < 100; i++) {
    generated.add(generateCollisionSafeDocNumber('NAK-IN', '2026-12-01', 1))
  }
  assert.equal(generated.size, 100)
})

// ---------------------------------------------------------------------------
// 2. DOCUMENT LIFECYCLE IMMUTABILITY & DOUBLE-REVERSAL GUARD
// ---------------------------------------------------------------------------
test('Digital Document Lifecycle: unapproved cannot post, posted immutable, double reversal blocked', () => {
  // Draft cannot be posted directly
  assert.throws(
    () => validateDigitalDocTransition({ currentStatus: 'DRAFT', action: 'POST' }),
    /MUST_BE_APPROVED_BEFORE_POST/
  )

  // Valid lifecycle DRAFT -> SUBMITTED -> APPROVED -> POSTED -> REVERSED
  const s1 = validateDigitalDocTransition({ currentStatus: 'DRAFT', action: 'SUBMIT' })
  const s2 = validateDigitalDocTransition({ currentStatus: s1, action: 'APPROVE' })
  const s3 = validateDigitalDocTransition({ currentStatus: s2, action: 'POST' })
  assert.equal(s3, 'POSTED')

  // Posted cannot be directly edited or cancelled
  assert.throws(
    () => validateDigitalDocTransition({ currentStatus: 'POSTED', action: 'EDIT' }),
    /IMMUTABLE_DOCUMENT/
  )
  assert.throws(
    () => validateDigitalDocTransition({ currentStatus: 'POSTED', action: 'CANCEL' }),
    /CANNOT_CANCEL_POSTED_USE_REVERSE/
  )

  // Single reversal allowed, second reversal strictly blocked
  const s4 = validateDigitalDocTransition({ currentStatus: 'POSTED', action: 'REVERSE' })
  assert.equal(s4, 'REVERSED')
  assert.throws(
    () => validateDigitalDocTransition({ currentStatus: 'REVERSED', action: 'REVERSE' }),
    /ALREADY_REVERSED/
  )
})

// ---------------------------------------------------------------------------
// 3. NO DOUBLE COUNTING ACROSS ARRIVAL & ACT + MULTI-BATCH PRESERVATION
// ---------------------------------------------------------------------------
test('Single Source of Truth: Act + ShopArrival counted once; two distinct same-day batches both preserved', () => {
  const productsCatalog = [
    { id: 229, name: 'Томат', unit: 'kg', type: 'RAW_MATERIAL' },
    { id: 999, name: 'Томат тайёр', unit: 'kg', type: 'FINISHED_GOOD' },
  ]
  const arrivals = [
    { id: 1, date: '2026-11-15', nomenclature: 'Томат', quantity: 500, supplier: 'FARMIX', batch: 'B1', finalDecision: 'Принято' },
    // Same date, same product, same supplier, DIFFERENT batch -> must BOTH be preserved!
    { id: 2, date: '2026-11-15', nomenclature: 'Томат', quantity: 300, supplier: 'FARMIX', batch: 'B2', finalDecision: 'Принято' },
  ]
  const acts = [
    { id: 101, actDate: '2026-11-15', productName: 'Томат', supplierName: 'FARMIX', batchNumber: 'B1', warehouseKg: 500, pricePerKg: 26000, decisionRating: 5 },
    { id: 102, actDate: '2026-11-15', productName: 'Томат', supplierName: 'FARMIX', batchNumber: 'B2', warehouseKg: 300, pricePerKg: 27000, decisionRating: 5 },
  ]

  const receipts = extractDeduplicatedPurchaseReceipts({
    arrivals,
    acts,
    productsCatalog,
    todayStr: '2026-12-01',
  })

  // Exactly 2 physical batches, NEVER 4 (acts must not double count arrivals!), and NEVER blocked!
  assert.equal(receipts.length, 2)
  assert.equal(receipts[0].productId, 229) // FINISHED_GOOD 999 excluded from raw material resolution!
  assert.equal(receipts[1].productId, 229)
  assert.equal(receipts[0].quantity + receipts[1].quantity, 800)
})

// ---------------------------------------------------------------------------
// 4. LOCALIZATION INVARIANCE, TOTALS CONSISTENCY, DEFECT MATH & READ-ONLY GET
// ---------------------------------------------------------------------------
test('Invariance across languages, JAMI equality, defect denominator, future period & read-only GET 405', async () => {
  // Language switch changes label only, never ID
  const catalog = { 229: { productId: 229, nameUz: 'Tomat', nameRu: 'Томат', nameEn: 'Tomato' } }
  assert.equal(resolveLocalizedProductName({ productId: 229, rawName: 'Томат', lang: 'uz', catalogMap: catalog }), 'Tomat')
  assert.equal(resolveLocalizedProductName({ productId: 229, rawName: 'Томат', lang: 'ru', catalogMap: catalog }), 'Томат')
  assert.equal(resolveLocalizedProductName({ productId: 229, rawName: 'Томат', lang: 'en', catalogMap: catalog }), 'Tomato')

  // JAMI equals exact sum of kg items & non-kg does not contaminate kg
  const period = resolveReportPeriod({ from: '2026-11-01', to: '2026-11-10' })
  const rep = calculateInventoryReport(
    {
      arrivals: [
        { id: 1, date: '2026-11-02', nomenclature: 'Томат', quantity: 100, supplier: 'S1', batch: '1', finalDecision: 'Принято' },
        { id: 2, date: '2026-11-03', nomenclature: 'Салат Айсберг', quantity: 200, supplier: 'S1', batch: '2', finalDecision: 'Принято' },
        { id: 3, date: '2026-11-03', nomenclature: 'Пакеты полиэтиленовые', quantity: 500, supplier: 'S2', batch: '3', finalDecision: 'Принято' },
      ],
      expenses: [],
      acts: [],
      products: [
        { id: 229, name: 'Томат', type: 'RAW_MATERIAL', isActive: true, unit: 'kg' },
        { id: 230, name: 'Салат Айсберг', type: 'RAW_MATERIAL', isActive: true, unit: 'kg' },
        { id: 400, name: 'Пакеты полиэтиленовые', type: 'PACKAGING', isActive: true, unit: 'dona' },
      ],
    },
    period
  )
  const kgItemsSum = rep.items.filter((i) => i.unit === 'kg').reduce((s, i) => s + (i.inflow || 0), 0)
  assert.equal(rep.totals.byUnit.kg.inflow, kgItemsSum)
  assert.equal(kgItemsSum, 300)

  // Future period strictly has empty inflows
  const futurePeriod = resolveReportPeriod({ from: '2028-01-01', to: '2028-01-31' })
  assert.equal(futurePeriod.future, true)
  const futureRep = calculateInventoryReport({ arrivals: [], expenses: [], acts: [] }, futurePeriod)
  assert.equal(futureRep.hasData, false)

  // Defect & production mass balance math
  assert.equal(calculateIncomingDefectRate({ acceptedQty: 900, rejectedQty: 100 }), 10)
  assert.equal(calculateWeightedDefectRate([{ defectQty: 10, baseQty: 100 }, { defectQty: 90, baseQty: 900 }]), 10)
  const bal = calculateProcessBalance({ rawInput: 500, finishedOutput: 420, confirmedTechWaste: 60, confirmedDefect: 20 })
  assert.equal(bal.unexplainedProcessDiff, 0)

  // GET /api/incoming-acts/sync-arrivals and DELETE /api/documents must block unsafe operations cleanly
  const syncGetRes = await syncArrivalsGet()
  assert.equal(syncGetRes.status, 405)

  const docDelRes = await documentsDelete()
  assert.equal(docDelRes.status, 405)
})
