import test from 'node:test'
import assert from 'node:assert/strict'
import { computeProductLossMetrics } from '../src/lib/productLossMetrics'
import { isDatabaseUnreachable, serverErrorResponse } from '../src/lib/apiErrorResponse'

const base = {
  consumedKg: 1000,
  outputKg: 800,
  availableRawKg: 1200,
  loggedTechWasteKg: 0,
  actualDefectKg: 0,
  processingDefectKg: 0,
  standardLossPercent: 15,
  criticalThreshold: 5,
}

test('loss and yield come from consumption and output of the same row', () => {
  const m = computeProductLossMetrics(base)
  assert.equal(m.techWasteKg, 200)
  assert.equal(m.productionYieldPercent, 80)
  assert.equal(m.actualLossPercent, 20)
  assert.equal(m.variancePercent, 5)
  assert.equal(m.lossStatus, 'WARNING')
  assert.equal(m.stockRelativeOutputPercent, 66.67)
})

test('unknown finished output is not 100% loss', () => {
  const m = computeProductLossMetrics({ ...base, outputKg: null })
  assert.equal(m.techWasteKg, null)
  assert.equal(m.productionYieldPercent, null)
  assert.equal(m.actualLossPercent, null)
  assert.equal(m.variancePercent, null)
  assert.equal(m.lossStatus, 'NO_DATA')
})

test('output above consumption gives no yield above 100% and is flagged', () => {
  const m = computeProductLossMetrics({ ...base, outputKg: 1657 })
  assert.equal(m.outputExceedsConsumption, true)
  assert.equal(m.productionYieldPercent, null)
  assert.equal(m.techWasteKg, null)
  assert.equal(m.lossStatus, 'NO_DATA')
})

test('logged waste and processing defects are used as recorded', () => {
  const logged = computeProductLossMetrics({ ...base, outputKg: null, loggedTechWasteKg: 120, actualDefectKg: 30 })
  assert.equal(logged.techWasteKg, 120)
  assert.equal(logged.actualLossPercent, 15)
  assert.equal(logged.lossStatus, 'NORMAL')
  const derived = computeProductLossMetrics({ ...base, actualDefectKg: 50, processingDefectKg: 50 })
  assert.equal(derived.techWasteKg, 150) // 1000 - 800 - 50: the defect is not counted twice
  assert.equal(derived.actualLossPercent, 20)
})

test('no consumption: no percentages; no norm: no status', () => {
  const none = computeProductLossMetrics({ ...base, consumedKg: 0 })
  assert.equal(none.actualLossPercent, null)
  assert.equal(none.actualDefectPercent, null)
  const noNorm = computeProductLossMetrics({ ...base, standardLossPercent: null })
  assert.equal(noNorm.actualLossPercent, 20)
  assert.equal(noNorm.lossStatus, 'NO_DATA')
  assert.equal(computeProductLossMetrics({ ...base, outputKg: 700 }).lossStatus, 'CRITICAL') // 30% vs 15% + 5
})

test('API errors: database outage is 503, raw Prisma text never reaches the browser', async () => {
  const orig = console.error
  console.error = () => {}
  try {
    const down = Object.assign(new Error("Can't reach database server at `db.example.neon.tech:5432`"), { name: 'PrismaClientInitializationError' })
    assert.equal(isDatabaseUnreachable(down), true)
    const r1 = serverErrorResponse(down, 'test')
    assert.equal(r1.status, 503)
    assert.doesNotMatch(JSON.stringify(await r1.json()), /neon\.tech/)

    const prismaErr = Object.assign(new Error('Invalid `prisma.survey.findMany()` invocation: column x'), { name: 'PrismaClientKnownRequestError', code: 'P2022' })
    const r2 = serverErrorResponse(prismaErr, 'test', 'Statistikani yuklashda xatolik')
    assert.equal(r2.status, 500)
    assert.equal((await r2.json()).error, 'Statistikani yuklashda xatolik')

    const r3 = serverErrorResponse(new Error('Mahsulot topilmadi'), 'test')
    assert.equal((await r3.json()).error, 'Mahsulot topilmadi')
  } finally {
    console.error = orig
  }
})

test('a raw summary output row mirrored by the finished row is counted once', async () => {
  const { mirroredRawOutputKeys } = await import('../src/lib/shopReport')
  const day = {
    'ТОМАТЫ': { kg: 2578 },
    'Томаты целые': { kg: 2578, ses: 4, korobki: 430, upakovki: 2578 },
    'Лук': { kg: 127 },
    'Лук салатный белый нарезанный': { kg: 127, ses: 2, korobki: 22, upakovki: 254 },
    'Мята': { kg: 0.8, korobki: 1 },
  }
  assert.deepEqual([...mirroredRawOutputKeys(day)].sort(), ['Лук', 'ТОМАТЫ'])
  // different weight: two real outputs, both kept
  assert.equal(mirroredRawOutputKeys({ 'ТОМАТЫ': { kg: 100 }, 'Томаты целые': { kg: 2578, korobki: 430 } }).size, 0)
  // a raw row with its own packaging is a real line
  assert.equal(mirroredRawOutputKeys({ 'ТОМАТЫ': { kg: 2578, korobki: 5 }, 'Томаты целые': { kg: 2578, korobki: 430 } }).size, 0)
})

// ---------------- consumption (rasxod) served in pages
import { consumptionItemsFromReport, consumptionRecordsPage, summarizeConsumption } from '../src/lib/consumptionQuery'
import { resolveProductMeta } from '../src/lib/productTaxonomy'

const consumptionReport = {
  items: [{ canonicalId: 'prod_tomato', name: 'Томат' }],
  movements: [
    { id: 'in1', type: 'IN', productId: 'prod_tomato', quantity: 999, unit: 'kg', date: '2026-11-01' },
    ...Array.from({ length: 45 }, (_, i) => ({
      id: `out${i}`, type: i % 5 === 0 ? 'KITCHEN' : 'PRODUCTION', productId: 'prod_tomato',
      batch: String(i % 3 + 1), quantity: 10, unit: 'kg', date: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`,
    })),
  ],
}

test('consumption: arrivals are not consumption; totals match the rows', () => {
  const items = consumptionItemsFromReport(consumptionReport)
  assert.equal(items.length, 45)
  const s = summarizeConsumption(items)
  assert.equal(s.count, 45)
  assert.equal(s.totalKg, 450)
  assert.equal(s.workshopsCount, 2)
  assert.equal(s.products.length, 1)
  assert.equal(s.products[0].count, 45)
})

test('consumption: one product page at a time, every row exactly once', () => {
  const items = consumptionItemsFromReport(consumptionReport)
  const id = resolveProductMeta('Томат').canonicalId
  const seen = new Set<string>()
  const first = consumptionRecordsPage(items, { canonicalId: id, page: 1, pageSize: 20 })
  assert.equal(first.total, 45)
  assert.equal(first.totalPages, 3)
  for (let p = 1; p <= first.totalPages; p++) {
    for (const r of consumptionRecordsPage(items, { canonicalId: id, page: p, pageSize: 20 }).records) seen.add(r.id)
  }
  assert.equal(seen.size, 45)
  const desc = first.records.map((r) => r.date)
  assert.deepEqual(desc, [...desc].sort().reverse())
  assert.equal(consumptionRecordsPage(items, { canonicalId: id, q: 'oshxona' }).total, 9)
  assert.equal(consumptionRecordsPage(items, { canonicalId: id, page: 99 }).page, 3) // clamped
  assert.equal(consumptionRecordsPage(items, { canonicalId: id, pageSize: 10_000 }).pageSize, 100)
})
