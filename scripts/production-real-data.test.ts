import test from 'node:test'
import assert from 'node:assert/strict'
import { extractVerifiedActualProductionFromRecords } from '../src/lib/productionPlanService'

const TODAY = '2026-12-04'

test('ProductionOrder and daily shop report for the same day+product are counted once', () => {
  const entries = extractVerifiedActualProductionFromRecords({
    todayStr: TODAY,
    orders: [
      {
        id: 7,
        status: 'COMPLETED',
        actualOutput: 120,
        createdAt: '2026-12-03T08:00:00Z',
        recipe: { outputProduct: { id: 1, name: 'Айсберг', unit: 'kg' } },
      },
    ],
    expenses: [{ id: 50, date: '2026-12-03', status: null, outputs: { 'Айсберг': 300 }, balances: null }],
  })
  const iceberg = entries.filter((e) => e.canonicalId === 'prod_iceberg' && e.date === '2026-12-03')
  assert.equal(iceberg.length, 1)
  assert.equal(iceberg[0].quantity, 300)
  assert.equal(iceberg[0].unit, 'kg')
  assert.match(iceberg[0].source, /^ShopExpense:50/)
})

test('ProductionOrder on a day without a shop report is kept', () => {
  const entries = extractVerifiedActualProductionFromRecords({
    todayStr: TODAY,
    orders: [
      {
        id: 8,
        status: 'COMPLETED',
        actualOutput: 95.5,
        createdAt: '2026-12-02T08:00:00Z',
        recipe: { outputProduct: { id: 1, name: 'Айсберг', unit: 'kg' } },
      },
    ],
    expenses: [{ id: 51, date: '2026-12-03', status: null, outputs: { 'Айсберг': 300 }, balances: null }],
  })
  const order = entries.find((e) => e.source === 'ProductionOrder:8')
  assert.ok(order)
  assert.equal(order.quantity, 95.5)
  assert.equal(order.date, '2026-12-02')
})

test('completed order without real output is not counted as produced', () => {
  const entries = extractVerifiedActualProductionFromRecords({
    todayStr: TODAY,
    orders: [
      {
        id: 9,
        status: 'COMPLETED',
        actualOutput: null,
        createdAt: '2026-12-02T08:00:00Z',
        recipe: { outputProduct: { id: 1, name: 'Айсберг', unit: 'kg' } },
      },
    ],
    expenses: [],
  })
  assert.equal(entries.length, 0)
})

test('kg unit check accepts Latin and Cyrillic spellings only', async () => {
  const { isKgUnit } = await import('../src/lib/units')
  for (const u of ['kg', 'KG', 'кг', 'Кг', 'kilogram', 'килограмм', undefined]) assert.equal(isKgUnit(u), true, String(u))
  for (const u of ['dona', 'korobka', 'шт', 'litr']) assert.equal(isKgUnit(u), false, u)
})
