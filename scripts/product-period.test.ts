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
  const unknown = totalOf([row({ startStock: 1, inflow: 5 }), row({ startStock: 2, inflow: null })], 'Jami')!
  assert.equal(unknown.inflow, null)
  assert.equal(brakPercentOf(5, 0), null)
})

test('total skips the periods before the product existed and merges finished products', () => {
  const t = totalOf([
    row({ from: '2026-08-01', to: '2026-08-31' }),
    row({ from: '2026-09-01', to: '2026-09-30', startStock: 0, inflow: 10, outflow: 8, kitchen: 0, produced: 6, brakRawKg: 8, brakKg: 2, endStock: 2, finished: [{ id: 'mix', outputKg: 6, brakRawKg: 8, brakKg: 2, brakPercent: 25, shared: true }] }),
    row({ from: '2026-10-01', to: '2026-10-31', startStock: 2, inflow: 5, outflow: 4, kitchen: 0, produced: 3, brakRawKg: 4, brakKg: 1, endStock: 3, finished: [{ id: 'mix', outputKg: 3, brakRawKg: 4, brakKg: 1, brakPercent: 25, shared: true }] }),
  ], 'Jami')!
  assert.equal(t.startStock, 0)
  assert.equal(t.inflow, 15)
  assert.equal(t.endStock, 3)
  assert.deepEqual(t.finished, [{ id: 'mix', outputKg: 9, brakRawKg: 12, brakKg: 3, brakPercent: 25, shared: true }])
})

test('group totals keep the output of a day whose brak cannot be measured', async () => {
  const { computeDailyBrak, computeDailyGroupTotals } = await import('../src/lib/shopReport')
  const day = { matrix: { 'Лимон': { 'Лимон': 2 }, 'Томаты': { 'Томаты целые': 100 } }, outputs: { 'Лимон': { kg: 2.1 }, 'Томаты целые': { kg: 80 } } }
  assert.deepEqual(computeDailyBrak(day).map((b) => [b.id, b.brakKg]), [['tomato', 20]])
  assert.deepEqual(computeDailyGroupTotals(day).map((t) => [t.id, t.rawKg, t.outputKg]), [['tomato', 100, 80], ['lemon', 2, 2.1]])
})

test('estimated plan: same weekday of the 4 weeks before; days ahead use the latest 4 before today', async () => {
  const { estimateDailyOutput } = await import('../src/lib/productionPlanService')
  const e = (date: string, quantity: number) => ({ date, canonicalId: 'prod_x', productName: 'X', quantity, unit: 'kg', source: 't' })
  // Mondays 9, 16, 23, 30 Nov 2026 with 100, 200, 300, 400 kg; the reports of those days exist
  const history = [e('2026-11-09', 100), e('2026-11-16', 200), e('2026-11-23', 300), e('2026-11-30', 400)]
  const reportDays = new Set(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-01'])
  const est = estimateDailyOutput({ history, reportDays, from: '2026-12-07', to: '2026-12-14', todayStr: '2026-12-09', keyOf: () => 'k' })
  const days = est.get('k')!
  // Mon 7 Dec (before today): 30, 23, 16, 9 Nov -> 250
  assert.equal(days.get('2026-12-07'), 250)
  // Mon 14 Dec (ahead): the latest Mondays before today = 7 Dec (no report), 30, 23, 16 Nov -> (400+300+200)/3
  assert.equal(days.get('2026-12-14'), 300)
  // Tuesday 8 Dec: 1 Dec has a report with nothing of X -> no estimate entry (0 is not stored)
  assert.equal(days.has('2026-12-08'), false)
})

test('issues take their batches from the oldest accepted delivery first; a day merges its issues', async () => {
  const { issueBatchesOf, mergeAllocations } = await import('../src/lib/issueBatches')
  const ok = 'Принято'
  const arrivals = [
    { id: 1, date: '2026-12-01', nomenclature: 'Томат', quantity: 100, batch: '1', supplier: 'A', finalDecision: ok },
    { id: 2, date: '2026-12-01', nomenclature: 'Томат', quantity: 50, batch: '2', supplier: 'B', finalDecision: 'Отклонено' },
    { id: 3, date: '2026-12-02', nomenclature: 'Томат', quantity: 80, batch: '3', supplier: 'C', finalDecision: ok },
  ]
  const moves = [
    { id: 'a', date: '2026-12-01', productId: 'prod_tomato', type: 'OUT', quantity: 60 },
    { id: 'b', date: '2026-12-02', productId: 'prod_tomato', type: 'KITCHEN', quantity: 10 },
    { id: 'c', date: '2026-12-02', productId: 'prod_tomato', type: 'OUT', quantity: 70 },
    { id: 'd', date: '2026-12-03', productId: 'prod_tomato', type: 'OUT', quantity: 60 },
  ]
  const f = issueBatchesOf('prod_tomato', arrivals, moves, '2026-12-10')
  assert.deepEqual(f.get('a')!.batches.map((b) => `${b.batch}:${b.kg}`), ['1:60'])
  // the rejected delivery is never used; the kitchen takes its share of the queue
  assert.deepEqual(f.get('c')!.batches.map((b) => `${b.batch}:${b.kg}`), ['1:30', '3:40'])
  // nothing left to take from: unknown batch, not spread over deliveries that were not there
  assert.deepEqual(f.get('d')!.batches.map((b) => `${b.batch}:${b.kg}`), ['3:40'])
  assert.equal(f.get('d')!.unallocatedKg, 20)
  const day = mergeAllocations([f.get('b')!, f.get('c')!])
  assert.deepEqual(day.batches.map((b) => `${b.batch}:${b.kg}`), ['1:40', '3:40'])
})

test('defective packaging: each column once, boxes are the corrugated ones, bags by their type', async () => {
  const { packagingDefectsOf } = await import('../src/lib/shopReport')
  const day = packagingDefectsOf([
    { 'Коробки БРАК': 5, 'Коробки2 БРАК': 5, 'Пакет БРАК': 12, 'Пакет 2 БРАК': 12, 'Пакеты 30×35 БРАК': 3, 'Мусорные пакеты БРАК': '2', Пакет: 900 },
  ])
  assert.deepEqual(Object.fromEntries(day), { pkg_box_corrugated: 5, pkg_bag_30x35: 3, pkg_bag_trash: 2, pkg_bag_general: 12 })
  // the issues row is read first; the daily report's expense only fills what it lacks
  assert.deepEqual(Object.fromEntries(packagingDefectsOf([{}, { 'Коробки БРАК': 4 }])), { pkg_box_corrugated: 4 })
  assert.equal(packagingDefectsOf([{ 'Коробки БРАК': 0 }]).size, 0)
})

test('quality acts: kind by rating, numbering, who signs, status', async () => {
  const q = await import('../src/lib/qualityActs')
  assert.equal(q.qualityActKindOfRating(2), 'REJECTION')
  assert.equal(q.qualityActKindOfRating(3), 'CONDITIONAL')
  assert.equal(q.qualityActKindOfRating(4), null)
  assert.equal(q.nextActNumber('REJECTION', 2026, ['ЗБ-2026/001', 'ЗБ-2026/009', 'УП-2026/020', 'ЗБ-2025/050']), 'ЗБ-2026/010')
  assert.equal(q.nextActNumber('CONDITIONAL', 2027, []), 'УП-2027/001')
  assert.equal(q.canSignSlot('WAREHOUSE_MANAGER', 'warehouse'), true)
  assert.equal(q.canSignSlot('QUALITY_CONTROL', 'warehouse'), false)
  // the three departments sign their own line, the director approves; no ADMIN signing for others
  assert.equal(q.canSignSlot('WAREHOUSE', 'warehouse'), true)
  assert.equal(q.canSignSlot('PRODUCTION', 'production'), true)
  assert.equal(q.canSignSlot('TECHNOLOGY', 'production'), false)
  assert.equal(q.canSignSlot('ADMIN', 'quality'), false)
  assert.equal(q.canSignSlot('DIRECTOR', 'director'), true)
  assert.equal(q.canSignSlot('DIRECTOR', 'quality'), false)
  assert.equal(q.slotOfRole('QUALITY_CONTROL'), 'quality')
  assert.equal(q.slotOfRole('INSPECTOR'), null)
  assert.deepEqual([...q.QUALITY_ACT_ROLES].sort(), ['DIRECTOR', 'PRODUCTION', 'QUALITY_CONTROL', 'WAREHOUSE', 'WAREHOUSE_MANAGER'])
  assert.deepEqual(q.COMMISSION_SLOTS, ['quality', 'warehouse', 'production'])
  const sig = { userId: 1, userName: 'x', role: 'X', signedAt: '', hash: '' }
  assert.equal(q.statusOfSignatures({}), 'DRAFT')
  assert.equal(q.statusOfSignatures({ quality: sig }), 'SIGNING')
  assert.equal(q.statusOfSignatures({ quality: sig, warehouse: sig }), 'SIGNING')
  assert.equal(q.statusOfSignatures({ quality: sig, warehouse: sig, production: sig }), 'SIGNED')
  assert.equal(q.statusOfSignatures({ quality: sig, warehouse: sig, production: sig, director: sig }), 'APPROVED')
  assert.equal(q.isFinalQualityAct('SIGNED'), true)
  assert.equal(q.isLockedQualityAct('SIGNED'), false)
  assert.equal(q.isLockedQualityAct('APPROVED'), true)
  assert.equal(q.isFinalQualityAct('SIGNING'), false)
  assert.deepEqual(q.missingTexts('REJECTION', { findings: 'гниль', decision: null, returnText: null, disposalText: null }), ['Возврат или утилизация'])
  // unknown price stays unknown: no sum is made up
  const snap = q.snapshotOfIncomingAct({ actNumber: '5', productName: 'ТОМАТ', supplierName: 'A', warehouseKg: 100, pricePerKg: null, decisionRating: 2 })
  assert.equal(snap.totalAmount, null)
  assert.equal(q.snapshotOfIncomingAct({ productName: 'ТОМАТ', supplierName: 'A', warehouseKg: '100', pricePerKg: '2500', decisionRating: 3 }).totalAmount, 250000)
})

test('total: a month whose receipt has no quantity keeps the total unknown, never a partial sum', async () => {
  const { totalOf } = await import('../src/lib/productPeriod')
  const row = (from: string, inflow: number | null, extra: object = {}) => ({ label: from, from, to: from, startStock: null, inflow, outflow: null, kitchen: null, produced: null, brakRawKg: null, brakKg: null, brakPercent: null, endStock: null, ...extra })
  const t = totalOf([row('2026-01-01', null, { inflowUnknownDates: ['2026-01-31'], issuesNotRecorded: true }), row('2026-07-01', 60, { issuesNotRecorded: true })], 'Jami')!
  assert.equal(t.inflow, null)
  assert.equal(t.issuesNotRecorded, true)
  assert.deepEqual(t.inflowUnknownDates, ['2026-01-31'])
})

test('gloves and hygiene entered on the issues row are the shop issues of those products', async () => {
  const { applyExpenseRow, readExpenseRow, HYGIENE_EXPENSE_FIELDS } = await import('../src/lib/shopReport')
  const { calculateInventoryReport } = await import('../src/lib/inventoryReport')
  const { resolveReportPeriod } = await import('../src/lib/reportPeriod')
  assert.equal(HYGIENE_EXPENSE_FIELDS.length, 15)
  const materials = applyExpenseRow({ Пакет: 100 }, { glovesL: 50, mask: 20, bag: 100 })
  assert.deepEqual(readExpenseRow({ date: '2026-12-01', materials }).glovesL, 50)
  const report = { isAutoGenerated: false, updatedBy: 'test', balances: { expense: { Айсберг: 10 } }, outputs: {} }
  const source = {
    arrivals: [{ id: 1, date: '2026-11-30', nomenclature: 'ПЕРЧАТКА (Л) синий', quantity: 500, finalDecision: 'Принято' }],
    expenses: [
      { id: 1, date: '2026-12-01', materials, balances: {} },
      { id: 2, date: '2026-12-02', materials: { Айсберг: 10, 'Перчатки нитриловые (L)': 30 }, balances: { report } },
    ],
    acts: [],
  }
  const r = calculateInventoryReport(source as any, resolveReportPeriod({ from: '2026-12-01', to: '2026-12-02' }))
  const out = r.movements.filter((m: any) => m.productId === 'hyg_gloves_l' && m.type === 'OUT').map((m: any) => [m.date, m.quantity])
  assert.deepEqual(out, [['2026-12-01', 50], ['2026-12-02', 30]])
  assert.ok(r.movements.some((m: any) => m.productId === 'hyg_mask' && m.type === 'OUT' && m.quantity === 20))
})
