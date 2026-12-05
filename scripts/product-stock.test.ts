import test from 'node:test'
import assert from 'node:assert/strict'

import { consumptionFromDailyReports, productStockFromInventoryItem, stockSignal } from '../src/lib/productStock'

const today = '2026-12-05'

test('vegetable with a recorded daily balance uses the daily-report closing', () => {
  const s = productStockFromInventoryItem(
    { endStock: 2380.6, balanceSourceKind: 'RECORDED_PLUS_MOVEMENTS', inflow: 462295.9, outflow: 460926.6 },
    today,
  )
  assert.deepEqual(s, { quantity: 2380.6, source: 'DAILY_REPORT', asOf: today, estimate: 2380.6 })
})

test('consumable without a recorded balance: arrivals − daily-report consumption, exact decimals', () => {
  const s = productStockFromInventoryItem({ endStock: null, balanceSourceKind: 'UNKNOWN', inflow: 6800, outflow: 1 }, today, { quantity: 5858.42, coverage: 1 })
  assert.deepEqual(s, { quantity: 941.58, source: 'IN_OUT', asOf: today, estimate: 941.58 })
})

test('no consumption ever recorded -> stock unknown (null); arrivals total only as a flagged estimate', () => {
  const s = productStockFromInventoryItem({ endStock: null, balanceSourceKind: 'UNKNOWN', inflow: 7160, outflow: 0 }, today, { quantity: 0, coverage: 0 })
  assert.deepEqual(s, { quantity: null, source: 'NO_OUTFLOW', asOf: today, estimate: 7160 })
})

test('consumption written on too few production days -> unknown', () => {
  const s = productStockFromInventoryItem({ endStock: null, balanceSourceKind: 'UNKNOWN', inflow: 129211, outflow: 0 }, today, { quantity: 26074, coverage: 214 / 376 })
  assert.deepEqual(s, { quantity: null, source: 'INCOMPLETE_OUTFLOW', asOf: today, estimate: 103137 })
})

test('consumption above arrivals -> unknown, not a negative or zero stock', () => {
  const s = productStockFromInventoryItem({ endStock: null, balanceSourceKind: 'UNKNOWN', inflow: 400, outflow: 0 }, today, { quantity: 403.41, coverage: 1 })
  assert.deepEqual(s, { quantity: null, source: 'INCONSISTENT', asOf: today, estimate: -3.41 })
})

test('missing inventory item -> NO_DATA', () => {
  assert.deepEqual(productStockFromInventoryItem(undefined, today), { quantity: null, source: 'NO_DATA', asOf: null, estimate: null })
})

test('daily-report consumption: totals by product and coverage from first record', () => {
  const id = (n: string) => n.toLowerCase()
  const c = consumptionFromDailyReports(
    [
      { date: '2026-11-01', materials: { Хлор: 10.1, Коробки: 0 } },
      { date: '2026-11-02', materials: { Хлор: 10.2, Коробки: 5 } },
      { date: '2026-11-03', materials: { Хлор: 10.3 } },
      { date: '2026-11-04', materials: { Хлор: 'x', Коробки: 7 } },
      { date: '2026-11-05', materials: {} },
    ],
    id,
  )
  assert.equal(c.get('хлор')!.quantity, 30.6)
  assert.equal(c.get('хлор')!.coverage, 3 / 4) // 11-04 written but not a number
  assert.equal(c.get('коробки')!.quantity, 12)
  assert.equal(c.get('коробки')!.coverage, 2 / 3) // production days 02, 03, 04
})

test('stock signal: trusted stock gives colours, unreliable stock never does', () => {

  assert.equal(stockSignal({ quantity: 0, estimate: 0 }, 100), 'RED')
  assert.equal(stockSignal({ quantity: 100, estimate: 100 }, 100), 'YELLOW') // at the minimum
  assert.equal(stockSignal({ quantity: 101, estimate: 101 }, 100), 'GREEN')
  assert.equal(stockSignal({ quantity: 5, estimate: 5 }, null), 'GREEN') // no minimum set: never a guessed YELLOW
  assert.equal(stockSignal({ quantity: null, estimate: 7160 }, 100), 'ESTIMATE')
  assert.equal(stockSignal({ quantity: null, estimate: -3.4 }, 100), 'ESTIMATE')
  assert.equal(stockSignal({ quantity: null, estimate: null }, 100), 'UNKNOWN')
})
