import test from 'node:test'
import assert from 'node:assert/strict'
import { computeOrderBrak, nextDailyOrderNumber, parseRecipeInput, recipeRawForOutput, recipeYieldRatio } from '../src/lib/productionBrak'
import { evaluateLiveOrderAutoCompletion, withBrak, type LiveProductionOrderRecord } from '../src/lib/productionLiveOrderService'

// Coleslaw-like recipe: 100 kg of cabbage + 25 kg of carrot give 100 kg of product (80% yield)
const recipe = {
  baseYieldQty: 100,
  outputProduct: { unit: 'kg' },
  ingredients: [
    { requiredQty: 100, inputProduct: { unit: 'kg' } },
    { requiredQty: 25, inputProduct: { unit: 'kg' } },
  ],
}

test('recipe gives the kg yield and the raw material needed for a plan', () => {
  assert.equal(recipeYieldRatio(recipe), 0.8)
  assert.equal(recipeRawForOutput(recipe, 400), 500)
  // pieces cannot be compared with kg -> no yield, not a guessed one
  assert.equal(recipeYieldRatio({ ...recipe, outputProduct: { unit: 'dona' } }), null)
  assert.equal(recipeYieldRatio(null), null)
})

test('brak = loss above the recipe norm; the natural loss is separated', () => {
  // 500 kg raw, norm 80% -> 400 kg expected, 370 kg came out
  const b = computeOrderBrak({ unit: 'kg', rawUsedKg: 500, actualOutputKg: 370, plannedOutputKg: 400, recipeYield: 0.8 })
  assert.equal(b.totalLossKg, 130)
  assert.equal(b.normOutputKg, 400)
  assert.equal(b.naturalLossKg, 100)
  assert.equal(b.brakKg, 30)
  assert.equal(b.brakPercent, 6)
  assert.equal(b.yieldPercent, 74)
  assert.equal(b.planGapKg, -30)
  assert.equal(b.normKnown, true)
})

test('output at or above the norm means zero brak', () => {
  const b = computeOrderBrak({ unit: 'kg', rawUsedKg: 500, actualOutputKg: 410, recipeYield: 0.8 })
  assert.equal(b.brakKg, 0)
  assert.equal(b.naturalLossKg, 100)
})

test('without a recipe the whole loss is brak and the norm is marked unknown', () => {
  const b = computeOrderBrak({ unit: 'kg', rawUsedKg: 500, actualOutputKg: 370 })
  assert.equal(b.brakKg, 130)
  assert.equal(b.brakPercent, 26)
  assert.equal(b.naturalLossKg, null)
  assert.equal(b.normKnown, false)
})

test('unknown inputs give unknown brak (null), never 0', () => {
  assert.equal(computeOrderBrak({ unit: 'kg', rawUsedKg: null, actualOutputKg: 370 }).brakKg, null)
  assert.equal(computeOrderBrak({ unit: 'kg', rawUsedKg: 500, actualOutputKg: null }).brakKg, null)
  assert.equal(computeOrderBrak({ unit: 'dona', rawUsedKg: 500, actualOutputKg: 370 }).brakKg, null)
})

test('order numbers continue per day and do not repeat', () => {
  const orders = [{ orderNumber: 'PRD-20261205-002' }, { orderNumber: 'PRD-20261205-007' }, { orderNumber: 'PRD-20261204-015' }]
  assert.equal(nextDailyOrderNumber(orders, '2026-12-05'), 'PRD-20261205-008')
  assert.equal(nextDailyOrderNumber(orders, '2026-12-06'), 'PRD-20261206-001')
})

test('recipe input is validated', () => {
  const ok = parseRecipeInput({ outputProductId: '5', baseYieldQty: '100', ingredients: [{ inputProductId: '7', requiredQty: '125' }] })
  assert.ok(ok.ok)
  assert.equal(parseRecipeInput({ outputProductId: 5, baseYieldQty: 0, ingredients: [{ inputProductId: 7, requiredQty: 1 }] }).ok, false)
  assert.equal(parseRecipeInput({ outputProductId: 5, baseYieldQty: 1, ingredients: [] }).ok, false)
  assert.equal(parseRecipeInput({ outputProductId: 5, baseYieldQty: 1, ingredients: [{ inputProductId: 5, requiredQty: 1 }] }).ok, false, 'product as its own raw material')
  assert.equal(parseRecipeInput({ outputProductId: 5, baseYieldQty: 1, ingredients: [{ inputProductId: 7, requiredQty: 1 }, { inputProductId: 7, requiredQty: 2 }] }).ok, false, 'duplicate')
  assert.equal(parseRecipeInput({ outputProductId: 5, baseYieldQty: 1, ingredients: [{ inputProductId: 7, requiredQty: -3 }] }).ok, false)
})

const order: LiveProductionOrderRecord = {
  id: 'o1',
  orderNumber: 'PRD-20261205-001',
  date: '2026-12-05',
  productId: 1,
  productName: 'Koul slou',
  nameUz: 'Koul slou',
  nameRu: 'Коул слоу',
  nameEn: 'Coleslaw',
  canonicalId: 'prod_coleslaw',
  unit: 'kg',
  plannedOutput: 400,
  actualOutput: null,
  rawIssuedKg: 500,
  recipeYield: 0.8,
  lineName: '1-Liniya',
  supervisorName: 'Ali',
  workerPinCode: '',
  notes: null,
  status: 'IN_PROGRESS',
  planId: null,
  startedAt: '2026-12-05T03:00:00.000Z',
  estimatedFinishAt: null,
  workdayCutoffAt: '2026-12-05T13:00:00.000Z',
  endedAt: null,
  autoCompleted: false,
  completionReason: null,
  createdBy: 'Ali',
  createdById: 2,
  updatedBy: 'Ali',
  updatedById: 2,
  updatedAt: '2026-12-05T03:00:00.000Z',
}

test('saving the real output stores the brak on the order (raw issued at start is used)', () => {
  const done = withBrak({ ...order, status: 'COMPLETED', actualOutput: 370 })
  assert.equal(done.rawConsumedKg, 500)
  assert.equal(done.brakKg, 30)
  assert.equal(done.naturalLossKg, 100)
})

test('end of the shift without a real output: the order stays open, no fake completion', () => {
  const r = evaluateLiveOrderAutoCompletion([order], { now: new Date('2026-12-05T13:30:00Z'), todayYmd: '2026-12-05' })
  assert.equal(r.changed, false)
  assert.equal(r.orders[0].status, 'IN_PROGRESS')
})

test('end of the shift with output in the daily report: completed and brak calculated', () => {
  const r = evaluateLiveOrderAutoCompletion([order], {
    now: new Date('2026-12-05T13:30:00Z'),
    todayYmd: '2026-12-05',
    shopExpenseOutputs: [{ date: '2026-12-05', canonicalId: 'prod_coleslaw', kg: 380, updatedAtMs: Date.parse('2026-12-05T10:00:00Z') }],
  })
  assert.equal(r.orders[0].status, 'COMPLETED')
  assert.equal(r.orders[0].actualOutput, 380)
  assert.equal(r.orders[0].brakKg, 20)
})
