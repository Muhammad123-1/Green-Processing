import { test } from 'node:test'
import assert from 'node:assert/strict'
import { brakPercentOf, defaultSelection, rangesFor, totalOf, weekOfDate, weeksOfMonth, type PeriodFigures } from '../src/lib/productPeriod'

test('weeks of a month are Monday–Sunday weeks cut at the month edges', () => {
  assert.deepEqual(weeksOfMonth(2026, 12).map((w) => `${w.from}..${w.to}`), [
    '2026-12-01..2026-12-06', '2026-12-07..2026-12-13', '2026-12-14..2026-12-20', '2026-12-21..2026-12-27', '2026-12-28..2026-12-31',
  ])
  assert.equal(weeksOfMonth(2026, 11).length, 6) // 1 Nov 2026 is a Sunday
  assert.equal(weeksOfMonth(2026, 11)[0].to, '2026-11-01')
  assert.deepEqual(weekOfDate('2026-12-09'), { year: 2026, month: 12, week: 2 })
})

test('ranges: today, a week, a month, a year of 12 months, a span of years', () => {
  const sel = { ...defaultSelection('2026-12-09'), week: { year: 2026, month: 11, week: 4 }, years: { from: 2024, to: 2026 } }
  assert.deepEqual(rangesFor('today', sel, '2026-12-09').map((r) => [r.from, r.to]), [['2026-12-09', '2026-12-09']])
  assert.deepEqual(rangesFor('week', sel, '2026-12-09').map((r) => [r.from, r.to]), [['2026-11-16', '2026-11-22']])
  assert.deepEqual(rangesFor('month', sel, '2026-12-09').map((r) => [r.from, r.to]), [['2026-12-01', '2026-12-31']])
  const year = rangesFor('year', sel, '2026-12-09')
  assert.equal(year.length, 12)
  assert.deepEqual([year[1].from, year[1].to], ['2026-02-01', '2026-02-28'])
  assert.deepEqual(rangesFor('years', sel, '2026-12-09').map((r) => r.from), ['2024-01-01', '2025-01-01', '2026-01-01'])
})

const row = (p: Partial<PeriodFigures>): PeriodFigures => ({ label: '', from: '', to: '', startStock: null, inflow: null, outflow: null, kitchen: null, produced: null, brakRawKg: null, brakKg: null, brakPercent: null, endStock: null, ...p })

test('total: opening of the first period, closing of the last, the rest added; unknown stays unknown', () => {
  const t = totalOf([
    row({ from: '2026-01-01', to: '2026-01-31', startStock: 100, inflow: 50, outflow: 40, kitchen: 0, produced: 30, brakRawKg: 40, brakKg: 10, endStock: 110 }),
    row({ from: '2026-02-01', to: '2026-02-28', startStock: 110, inflow: 20, outflow: 60, kitchen: 0, produced: 45, brakRawKg: 60, brakKg: 15, endStock: 70 }),
    row({ from: '2026-03-01', to: '2026-03-31', future: true }),
  ], 'Jami')!
  assert.equal(t.startStock, 100)
  assert.equal(t.endStock, 70)
  assert.equal(t.inflow, 70)
  assert.equal(t.produced, 75)
  assert.equal(t.brakPercent, 25)
  const unknown = totalOf([row({ inflow: 5 }), row({ inflow: null })], 'Jami')!
  assert.equal(unknown.inflow, null)
  assert.equal(brakPercentOf(5, 0), null)
})
