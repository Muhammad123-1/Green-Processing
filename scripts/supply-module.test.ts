import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSupplyDemandPlanFromData,
  calculateNetPurchaseNeed,
  calculateRawRequirement,
  calculateReorderMetrics,
} from '../src/lib/supplyDemandService'
import {
  computePoLineQuantities,
  computePoStatusAndOverdue,
} from '../src/lib/supplyProcurementService'
import {
  calculateAbcAnalysis,
  calculatePoDeliveryKpis,
} from '../src/lib/supplyAnalyticsService'
import {
  canApproveSupplyDocuments,
  canCreatePurchaseRequest,
  canManagePurchaseOrders,
  canManageSupplyBudget,
  canViewSupply,
} from '../src/lib/supplyAuth'
import { getDemandStatusLabel, getPoStatusLabel, getPrStatusLabel } from '../src/lib/supplyI18n'

// ---------------------------------------------------------------------------
// 1. DEMAND PLANNING & BOM / YIELD
// ---------------------------------------------------------------------------
test('Demand: approved yield, BOM loss guard, non-overlapping reservations & inbound, blocked/expired stock', () => {
  // Unapproved yield must return null (NEVER fabricate 85%!)
  assert.equal(calculateRawRequirement({ plannedFinishedQty: 850, approvedYieldFraction: null }), null)

  // Approved 85% yield: 850 / 0.85 = 1000
  assert.equal(calculateRawRequirement({ plannedFinishedQty: 850, approvedYieldFraction: 0.85 }), 1000)

  // If BOM already includes loss, yield must NOT be applied a second time
  assert.equal(
    calculateRawRequirement({
      plannedFinishedQty: 100,
      approvedYieldFraction: 0.85,
      bomQtyPerUnit: 1.2,
      bomIncludesLoss: true,
    }),
    120
  )

  // Example from specification: 1000 gross + 100 safety - 400 usable - 200 inbound = 500 net purchase
  const net = calculateNetPurchaseNeed({
    grossRequirement: 1000,
    targetSafetyStock: 100,
    verifiedUsableOnHand: 400,
    reservationsForOtherDemand: 0,
    confirmedInboundDueByNeedDate: 200,
  })
  assert.equal(net.netPurchaseNeed, 500)
  assert.equal(net.isReliable, true)

  // Unknown on-hand stock never produces fake recommendation
  const unknownNet = calculateNetPurchaseNeed({
    grossRequirement: 1000,
    targetSafetyStock: 100,
    verifiedUsableOnHand: null,
  })
  assert.equal(unknownNet.netPurchaseNeed, null)
  assert.equal(unknownNet.isReliable, false)
  assert.equal(unknownNet.reason, 'UNVERIFIED_ON_HAND_STOCK')

  // Chronological two-day demand does NOT double-count usable stock or inbound PO
  const demandPlan = buildSupplyDemandPlanFromData({
    todayStr: '2026-12-01',
    needDate: '2026-12-03',
    products: [{ id: 10, name: 'Томат', type: 'RAW_MATERIAL', unit: 'kg', isActive: true }],
    inventoryItems: [
      {
        canonicalId: 'prod_tomato',
        productId: 10,
        name: 'Томат',
        category: 'PRIMARY',
        unit: 'kg',
        endStock: 500, // 100 of this is expired/blocked below -> 400 usable
        weeklyAvg: 700,
        consumptionDiagnostics: { reliable: true },
      },
    ],
    batches: [
      { productId: 10, quantity: 100, qcStatus: 'QUARANTINE', expirationDate: '2026-12-01' },
    ],
    productionPlans: [
      { id: 'P1', planDate: '2026-12-01', productId: 10, productName: 'Томат', canonicalId: 'prod_tomato', plannedQuantity: 255, unit: 'kg', status: 'ACTIVE', createdAt: '', updatedAt: '' },
      { id: 'P2', planDate: '2026-12-02', productId: 10, productName: 'Томат', canonicalId: 'prod_tomato', plannedQuantity: 255, unit: 'kg', status: 'ACTIVE', createdAt: '', updatedAt: '' },
    ],
    approvedRecipes: [],
    openPoLines: [{ productId: 10, openQuantity: 200, expectedDate: '2026-12-01', unit: 'kg' }],
    normsByProductId: {
      10: {
        productId: 10,
        canonicalId: 'prod_tomato',
        approvedYieldFraction: 0.85, // 255 / 0.85 = 300 gross per day
        bomIncludesLoss: false,
        approvedSafetyStock: 100,
        approvedLeadTimeDays: 2,
        approvedMaxStorageDays: 7,
        shelfLifeDays: 7,
        approvedBaselinePrice: 26000,
        currency: 'UZS',
        approvedBy: 'Tech',
        approvedAt: '',
        notes: null,
        version: 1,
      },
    },
  })

  assert.equal(demandPlan.rows.length, 2)
  // Day 1: 300 gross + 100 safety - 400 usable - 200 inbound -> 0 buy (consumes 300 of usable stock + 100 inbound or leaves 100 usable + 200 inbound)
  assert.equal(demandPlan.rows[0].grossRequirement, 300)
  assert.equal(demandPlan.rows[0].reservedForOtherDemand, 0)
  // Day 2: 300 gross + 100 safety - (400 - 300 = 100 usable!) -> only 300 reserved so Day 2 cannot reuse Day 1's 300 kg
  assert.equal(demandPlan.rows[1].reservedForOtherDemand, 300)
  assert.equal(demandPlan.rows[1].usableStockAfterReservations, 100)
})

// ---------------------------------------------------------------------------
// 2. SAFETY STOCK, ROP & BLOCKED STOCK SEPARATION
// ---------------------------------------------------------------------------
test('Safety Stock & ROP: blocked-only vs out-of-stock, positive stock never out-of-stock, no 30-day default', () => {
  const blockedOnly = calculateReorderMetrics({
    usableStock: 0,
    blockedOrExpiredQty: 150,
    hasBlockedStock: true,
    verifiedWeeklyConsumption: 700,
    consumptionReliable: true,
    approvedLeadTimeDays: 2,
    safetyStock: 50,
  })
  assert.equal(blockedOnly.stockStatus, 'BLOCKED_ONLY')
  assert.equal(blockedOnly.reorderPoint, 250) // (700/7)*2 + 50 = 250
  assert.equal(blockedOnly.theoreticalMaxStock, null) // no fake 30-day default!

  const positive = calculateReorderMetrics({
    usableStock: 500,
    eligibleOpenInbound: 100,
    verifiedWeeklyConsumption: 700,
    consumptionReliable: true,
    approvedLeadTimeDays: 2,
    safetyStock: 50,
    approvedStorageDays: 5,
  })
  assert.equal(positive.stockStatus, 'SUFFICIENT')
  assert.equal(positive.inventoryPosition, 600)
  assert.equal(positive.theoreticalMaxStock, 500) // 100/day * 5 days
})

// ---------------------------------------------------------------------------
// 3. PO MATH, LIFECYCLE, OVER-DELIVERY & OTD/OTIF
// ---------------------------------------------------------------------------
test('PO: rejected qty keeps OpenQty open, over-delivery flagged, overdue keeps PARTIALLY_RECEIVED, OTD/OTIF denominator', () => {
  // Ordered 100, accepted 80, rejected 10 -> open must be 20 (NOT 10!), rejected doesn't fulfill order
  const line = computePoLineQuantities({
    orderedQuantity: 100,
    acceptedQuantity: 80,
    rejectedQuantity: 10,
    cancelledQuantity: 0,
  })
  assert.equal(line.openQuantity, 20)
  assert.equal(line.discrepancyStatus, 'SHORT_WITH_REJECTION')

  // Over-delivery 120 accepted on 100 ordered -> discrepancy flagged, not truncated
  const over = computePoLineQuantities({
    orderedQuantity: 100,
    acceptedQuantity: 120,
    rejectedQuantity: 0,
    cancelledQuantity: 0,
  })
  assert.equal(over.openQuantity, 0)
  assert.equal(over.overDeliveredQuantity, 20)
  assert.equal(over.discrepancyStatus, 'OVER_DELIVERED')

  // Overdue PO with partial receipt retains status PARTIALLY_RECEIVED + isOverdue: true
  const st = computePoStatusAndOverdue({
    storedStatus: 'ORDERED',
    expectedDate: '2026-11-20',
    todayStr: '2026-12-01',
    lines: [{ orderedQuantity: 100, acceptedQuantity: 40, cancelledQuantity: 0 }],
  })
  assert.equal(st.status, 'PARTIALLY_RECEIVED')
  assert.equal(st.isOverdue, true)

  // OTD / OTIF evaluation:
  // Line 1: On time + full + 0 rejected -> OTD hit & OTIF hit
  // Line 2: Overdue still open -> in denominator as miss (NOT hidden!)
  // Line 3: Future expectedDate not delivered -> excluded from denominator
  // Line 4: Cancelled -> excluded from denominator
  const kpi = calculatePoDeliveryKpis({
    todayStr: '2026-12-01',
    lines: [
      { poStatus: 'RECEIVED', expectedDate: '2026-11-25', orderedAt: '2026-11-20', orderedQuantity: 100, acceptedQuantity: 100, rejectedQuantity: 0, cancelledQuantity: 0, lastReceiptDate: '2026-11-24' },
      { poStatus: 'ORDERED', expectedDate: '2026-11-28', orderedAt: '2026-11-20', orderedQuantity: 100, acceptedQuantity: 0, rejectedQuantity: 0, cancelledQuantity: 0, lastReceiptDate: null },
      { poStatus: 'ORDERED', expectedDate: '2026-12-10', orderedAt: '2026-11-30', orderedQuantity: 100, acceptedQuantity: 0, rejectedQuantity: 0, cancelledQuantity: 0, lastReceiptDate: null },
      { poStatus: 'CANCELLED', expectedDate: '2026-11-20', orderedAt: '2026-11-15', orderedQuantity: 100, acceptedQuantity: 0, rejectedQuantity: 0, cancelledQuantity: 0, lastReceiptDate: null },
    ],
  })
  assert.equal(kpi.eligibleLinesCount, 2)
  assert.equal(kpi.otdRatePercent, 50)
  assert.equal(kpi.otifRatePercent, 50)
  assert.equal(kpi.avgLeadTimeDays, 4)
})

// ---------------------------------------------------------------------------
// 4. ABC ANALYSIS, LOCALIZATION & RBAC SECURITY
// ---------------------------------------------------------------------------
test('ABC Analysis, UZ/RU/EN localization invariants & strict RBAC', () => {
  const abc = calculateAbcAnalysis([
    { canonicalId: 'p1', productId: 1, nameUz: 'Tomat', nameRu: 'Томат', nameEn: 'Tomato', unit: 'kg', verifiedValue: 800, acceptedQty: 10, pricedQty: 10, docCount: 1 },
    { canonicalId: 'p2', productId: 2, nameUz: 'Aysberg', nameRu: 'Айсберг', nameEn: 'Iceberg', unit: 'kg', verifiedValue: 150, acceptedQty: 10, pricedQty: 10, docCount: 1 },
    { canonicalId: 'p3', productId: 3, nameUz: 'Piyoz', nameRu: 'Лук', nameEn: 'Onion', unit: 'kg', verifiedValue: 50, acceptedQty: 10, pricedQty: 10, docCount: 1 },
  ])
  assert.equal(abc.totalVerifiedValue, 1000)
  assert.equal(abc.thresholdPolicyStatus, 'WAITING_FOR_BUSINESS_CONFIRMATION')
  assert.equal(abc.rows[0].abcClass, 'A')
  assert.equal(abc.rows[1].abcClass, 'B')
  assert.equal(abc.rows[2].abcClass, 'C')

  // Localization strings differ cleanly across UZ/RU/EN
  assert.notEqual(getPrStatusLabel('APPROVED', 'uz'), getPrStatusLabel('APPROVED', 'ru'))
  assert.notEqual(getPoStatusLabel('PARTIALLY_RECEIVED', 'uz'), getPoStatusLabel('PARTIALLY_RECEIVED', 'en'))
  assert.notEqual(getDemandStatusLabel('BLOCKED_ONLY', 'ru'), getDemandStatusLabel('BLOCKED_ONLY', 'en'))

  // RBAC enforcement
  assert.equal(canViewSupply('SUPPLY'), true)
  assert.equal(canViewSupply('SUPPLIER'), false)
  assert.equal(canCreatePurchaseRequest('SUPPLY'), true)
  assert.equal(canManagePurchaseOrders('PRODUCTION'), false)
  assert.equal(canApproveSupplyDocuments('SUPPLY'), false)
  assert.equal(canApproveSupplyDocuments('DIRECTOR'), true)
  assert.equal(canManageSupplyBudget('SUPPLY'), false)
  assert.equal(canManageSupplyBudget('ACCOUNTING'), true)
})

// ---------------------------------------------------------------------------
// 5. REGRESSIONS (supply audit fixes)
// ---------------------------------------------------------------------------
test('PO status: reversing all receipts never drops a sent PO back to DRAFT', () => {
  // Stored PARTIALLY_RECEIVED, every receipt reversed -> must stay ORDERED (was DRAFT -> re-approvable)
  const afterReversal = computePoStatusAndOverdue({
    storedStatus: 'PARTIALLY_RECEIVED',
    expectedDate: '2026-11-20',
    todayStr: '2026-12-01',
    lines: [{ orderedQuantity: 100, acceptedQuantity: 0, cancelledQuantity: 0 }],
  })
  assert.equal(afterReversal.status, 'ORDERED')
  assert.equal(afterReversal.isOverdue, true)

  const fromReceived = computePoStatusAndOverdue({
    storedStatus: 'RECEIVED',
    expectedDate: null,
    todayStr: '2026-12-01',
    lines: [{ orderedQuantity: 50, acceptedQuantity: 0, cancelledQuantity: 0 }],
  })
  assert.equal(fromReceived.status, 'ORDERED')

  // Genuine DRAFT stays DRAFT and is never overdue
  const draft = computePoStatusAndOverdue({
    storedStatus: 'DRAFT',
    expectedDate: '2026-11-20',
    todayStr: '2026-12-01',
    lines: [{ orderedQuantity: 50, acceptedQuantity: 0, cancelledQuantity: 0 }],
  })
  assert.equal(draft.status, 'DRAFT')
  assert.equal(draft.isOverdue, false)

  // Cancelled remainder + accepted part closes the PO as RECEIVED, not open forever
  const closedByCancel = computePoStatusAndOverdue({
    storedStatus: 'ORDERED',
    expectedDate: '2026-11-20',
    todayStr: '2026-12-01',
    lines: [{ orderedQuantity: 100, acceptedQuantity: 60, cancelledQuantity: 40 }],
  })
  assert.equal(closedByCancel.status, 'RECEIVED')
  assert.equal(closedByCancel.isOverdue, false)
})

test('Supply RBAC: shortages dispatch (PO management) is limited to ADMIN/DIRECTOR/SUPPLY', () => {
  for (const role of ['ADMIN', 'DIRECTOR', 'SUPPLY']) assert.equal(canManagePurchaseOrders(role), true)
  for (const role of ['SUPPLIER', 'WAREHOUSE', 'PRODUCTION', 'ACCOUNTING', 'KITCHEN', 'SALES', '', null]) {
    assert.equal(canManagePurchaseOrders(role), false)
  }
  // External supplier accounts must not read internal supply data (dashboard/shortages/match-arrivals GET)
  assert.equal(canViewSupply('SUPPLIER'), false)
  assert.equal(canViewSupply('SALES'), false)
  assert.equal(canViewSupply('supply'), true)
})
