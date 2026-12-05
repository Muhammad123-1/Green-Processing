import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculateInventoryReport, stockCoverage, sumKnown } from '../src/lib/inventoryReport'
import { resolveReportPeriod, tashkentDate } from '../src/lib/reportPeriod'
import { LatestReportRequest } from '../src/lib/latestReportRequest'
import { matchReceiptCost, catalogIdentity, supplierLookupKey } from '../src/lib/inventoryEvidence'
import { inventoryMeta } from '../src/lib/inventoryReport'
import { sanitizeDayReport } from '../src/lib/shopReport'

const now = new Date('2026-11-30T07:00:00Z')
const period = (from: string, to = from) => resolveReportPeriod({ from, to }, now)
const arrival = (id: number, date: string, quantity: number, batch = `B${id}`) => ({ id, date, quantity, nomenclature: 'Томат', batch, supplier: 'Supplier', finalDecision: 'Принято' })
const expense = (id: number, date: string, out: number, start?: number, end?: number) => ({ id, date, materials: { Томат: out }, balances: { ...(start === undefined ? {} : { start: { tomato: start } }), ...(end === undefined ? {} : { end: { tomato: end } }) } })
const price = (id: number, date: string, cost: number) => ({ id, actDate: date, actNumber: `A${id}`, productName: 'Томат', batchNumber: `B${id}`, supplierName: 'Supplier', decisionRating: 4, pricePerKg: cost, warehouseKg: 10 })
const calc = (arrivals: any[], expenses: any[], from = '2026-11-01', to = '2026-11-30', acts: any[] = []) => calculateInventoryReport({ arrivals, expenses, acts }, period(from, to))

test('receipt cost needs exact quantity and a unique source document', () => {
  const a = arrival(1, '2026-11-01', 10)
  const identity = (name: string) => inventoryMeta(name).canonicalId
  assert.equal(matchReceiptCost(a, [{...price(1,'2026-11-01',3),warehouseKg:9}],identity,[a]).status,'AMBIGUOUS')
  assert.equal(matchReceiptCost(a, [price(1,'2026-11-01',3)],identity,[a,{...a,id:2}]).status,'AMBIGUOUS')
  assert.equal(matchReceiptCost(a, [price(1,'2026-11-01',3)],identity,[a]).price,3)
})
test('similar raw products and competing catalog IDs stay separate', () => {
  assert.notEqual(inventoryMeta('Айсберг листовой').canonicalId,inventoryMeta('Салат Айсберг').canonicalId)
  const products=[{id:216,name:'Томат',type:'FINISHED_GOOD'},{id:226,name:'Tomat',type:'RAW_MATERIAL'},{id:229,name:'Томат',type:'RAW_MATERIAL'}]
  assert.deepEqual(catalogIdentity('Томат',products,n=>inventoryMeta(n).canonicalId).candidateIds,[226,229])
})
test('explicit zero survives daily report sanitization', () => {
  const report=sanitizeDayReport({balances:{expense:{tomato:0},end:{tomato:0,iceberg:'not a number'}},status:'completed'})
  assert.equal(report.balances.expense?.tomato,0)
  assert.equal(report.balances.end?.tomato,0)
  assert.equal(report.balances.end?.iceberg,undefined)
})

test('Tashkent midnight and half-open UTC boundaries', () => {
  assert.equal(tashkentDate(new Date('2026-11-29T19:00:00Z')), '2026-11-30')
  const p = period('2026-11-29')
  assert.equal(p.startInstant!.toISOString(), '2026-11-28T19:00:00.000Z')
  assert.equal(p.endExclusive.toISOString(), '2026-11-29T19:00:00.000Z')
})
test('all named quick periods resolve against business time', () => {
  const expected: Record<string, string> = { today: '2026-11-30', yesterday: '2026-11-29', week: '2026-11-30', lastWeek: '2026-11-23', month: '2026-11-01', lastMonth: '2026-10-01', year: '2026-01-01', lastYear: '2025-01-01' }
  for (const [name, from] of Object.entries(expected)) assert.equal(resolveReportPeriod({ period: name }, now).from, from)
})
test('invalid, reversed and incomplete custom ranges reject', () => {
  for (const input of [{ from: '2026-02-30' }, { from: 'bad' }, { from: '2026-12-01', to: '2026-11-01' }, { period: 'custom', from: '2026-11-01' }]) assert.throws(() => resolveReportPeriod(input, now))
})
test('future year and month are empty without carried stock', () => {
  for (const from of ['2027-01-01', '2026-12-01']) assert.equal(calc([arrival(1, '2026-11-01', 5)], [expense(1, '2026-11-01', 0, 20)], from, from).hasData, false)
})
test('partial future range caps actual date and observed denominator', () => {
  const r = calc([arrival(1, '2026-12-01', 999)], [expense(1, '2026-11-30', 7, 100)], '2026-11-01', '2026-12-31')
  assert.equal(r.period.to, '2026-11-30'); assert.equal(r.items[0].inflow, 0); assert.equal(r.items[0].weeklyAvg, 49)
})
test('opening + in - production - kitchen conserves balance', () => {
  const e: any = expense(1, '2026-11-02', 20, 100, 85); e.balances.kitchen = { tomatoes: 5 }
  const r = calc([arrival(1, '2026-11-02', 10)], [e]); const item = r.items[0]
  assert.equal(item.startStock, 100); assert.equal(item.endStock, 85); assert.equal(item.kitchenTransfer, 5)
  assert.equal(item.balanceDifference, 0)
})
test('kitchen is a subset of manual report expense, not subtracted twice', () => {
  const e = { id: 1, date: '2026-11-02', balances: { kitchen: { tomatoes: 5 }, report: { balances: { start: { tomato: 100 }, expense: { tomato: 25 }, end: { tomato: 75 } } } } }
  const i = calc([], [e]).items[0]
  assert.equal(i.outflow, 20); assert.equal(i.kitchenTransfer, 5); assert.equal(i.endStock, 75)
})
test('historical inactive day carries verified previous closing', () => {
  const i = calc([], [expense(1, '2026-11-01', 10, 100, 90)], '2026-11-02').items[0]
  assert.equal(i.startStock, 90); assert.equal(i.endStock, 90); assert.equal(i.inflow, 0); assert.equal(i.outflow, 0)
})
test('adjacent periods share closing/opening and never use later operations', () => {
  const es = [expense(1, '2026-11-01', 10, 100), expense(2, '2026-11-02', 5)]
  const a = calc([], es, '2026-11-01', '2026-11-01').items[0]
  const b = calc([], es, '2026-11-02', '2026-11-02').items[0]
  assert.equal(a.endStock, b.startStock); assert.equal(a.weeklyAvg, 70); assert.equal(b.weeklyAvg, 52.5)
})
test('duplicate identity counted once and diagnosed', () => {
  const a = arrival(1, '2026-11-01', 5)
  const r = calc([a, a], [expense(1, '2026-11-01', 0, 0)])
  assert.equal(r.items[0].inflow, 5); assert.ok(r.issues.some(i => i.code === 'DUPLICATE_OR_MISSING_ID'))
})
test('draft/rejected/cancelled quantities are not actual receipts or consumption', () => {
  const r = calc([{ ...arrival(1, '2026-11-01', 999), finalDecision: 'REJECTED' }], [{ ...expense(1, '2026-11-01', 999, 100), status: 'DRAFT' }])
  assert.equal(r.movements.length, 0)
})
test('FIFO remaining batches retain actual historical cost using decimal arithmetic', () => {
  const r = calc([arrival(1, '2026-11-01', 10), arrival(2, '2026-11-02', 10)], [expense(1, '2026-11-01', 0, 0), expense(2, '2026-11-02', 15)], '2026-11-01', '2026-11-02', [price(1, '2026-11-01', 0.1), price(2, '2026-11-02', 0.3)])
  assert.equal(r.items[0].endStock, 5); assert.equal(r.items[0].sum, 1.5); assert.equal(r.items[0].price, 0.3); assert.equal(r.totals.sum, null)
})
test('missing or ambiguous historical batch prices stay unknown', () => {
  const i = calc([arrival(1, '2026-11-01', 10)], [expense(1, '2026-11-01', 0, 0)]).items[0]
  assert.equal(i.sum, null); assert.equal(i.price, null)
  const r = calc([arrival(1, '2026-11-01', 10)], [expense(1, '2026-11-01', 0, 0)], '2026-11-01', '2026-11-01', [price(1, '2026-11-01', 2), price(1, '2026-11-01', 3)])
  assert.equal(r.items[0].sum, null)
})
test('missing opening is unknown; automatic snapshots do not invent certainty', () => {
  const r = calc([arrival(1, '2026-11-01', 10)], [{ id: 1, date: '2026-11-01', materials: { Томат: 2 }, balances: { report: { isAutoGenerated: true, balances: { start: { tomato: 100 }, end: { tomato: 108 } } } } }])
  assert.equal(r.items[0].startStock, null); assert.equal(r.items[0].endStock, null); assert.equal(r.totals.sum, null)
})
test('nearest completed snapshot preserves current quantity and exposes discrepancies', () => {
  const completed = { id: 1, date: '2026-11-01', materials: {}, balances: { report: { status: 'completed', isAutoGenerated: false, balances: { start: { tomato: 100 }, expense: { tomato: 5 }, end: { tomato: 80 } } } } }
  const i = calc([], [completed]).items[0]
  assert.equal(i.endStock, 80); assert.equal(i.expectedAtRecordedDate, 95); assert.equal(i.recordedClosing, 80); assert.equal(i.balanceDifference, 15)
  assert.equal(i.balanceSourceDate, '2026-11-01'); assert.equal(i.balanceSourceApproval, 'COMPLETED_DOCUMENT'); assert.equal(i.dataStatus, 'PARTIAL')
})
test('negative inventory is preserved and reconciliation shows evidence', () => {
  const r = calc([], [expense(1, '2026-11-01', 15, 10, 0)])
  assert.equal(r.items[0].endStock, -5); assert.equal(r.items[0].balanceDifference, -5)
  assert.ok(r.issues.some(i => i.code === 'NEGATIVE_INVENTORY')); assert.ok(r.issues.some(i => i.code === 'BALANCE_DIFFERENCE'))
})
test('zero consumption days are observed; missing days are not silently zero', () => {
  const i = calc([], [expense(1, '2026-11-01', 10, 100), expense(2, '2026-11-03', 0)], '2026-11-01', '2026-11-10').items[0]
  assert.equal(i.observedDays, 2); assert.equal(i.weeklyAvg, 35)
})
test('weekly averages use exact 28-day lookback ending at selected date', () => {
  const i = calc([], [expense(1, '2026-10-31', 1000, 2000), expense(2, '2026-11-03', 7)], '2026-11-30').items[0]
  assert.equal(i.lookbackStart, '2026-11-03'); assert.equal(i.weeklyAvg, 49)
})
test('coverage distinguishes zero, unknown, undefined and negative', () => {
  for (const [stock, weekly, weeks] of [[100, 50, 2], [100, 200, 0.5], [0, 50, 0]]) assert.equal(stockCoverage(stock, weekly).weeks, weeks)
  assert.equal(stockCoverage(100, 0).state, 'NO_CONSUMPTION')
  assert.equal(stockCoverage(0, 0).state, 'UNDEFINED')
  assert.equal(stockCoverage(null, 50).state, 'UNKNOWN')
  assert.equal(stockCoverage(-1, 50).state, 'NEGATIVE_STOCK')
})
test('all totals equal their scope and do not mix quantity units', () => {
  const r = calc([], [expense(1, '2026-11-01', 0, 100)])
  assert.equal(r.totals.endStock, 100); assert.equal(sumKnown([0, 2, 3]), 5); assert.equal(sumKnown([0, null]), null)
})
test('invalid quantities remain unknown rather than zero', () => {
  const r = calc([], [{ id: 1, date: '2026-11-01', materials: { Томат: 'bad' }, balances: { start: { tomato: 10 } } }])
  assert.equal(r.items[0].endStock, null); assert.equal(r.items[0].outflow, null)
})
test('rapid date change rejects a late response even if transport ignores abort', async () => {
  const requests = new LatestReportRequest()
  let resolveOld!: (value: string) => void
  let shown: string | null = null
  const old = requests.begin()
  const slow = new Promise<string>(resolve => { resolveOld = resolve }).then(value => { if (old.isCurrent()) shown = value })
  const current = requests.begin()
  assert.equal(old.signal.aborted, true)
  if (current.isCurrent()) shown = 'future-empty'
  resolveOld('previous-year-stock')
  await slow
  assert.equal(shown, 'future-empty')
  requests.cancel(); assert.equal(current.isCurrent(), false)
})
test('API error from old selection cannot replace current result or loading state', () => {
  const requests = new LatestReportRequest(); const old = requests.begin(); const current = requests.begin()
  let state = 'current-loading'
  if (old.isCurrent()) state = 'old-error'
  assert.equal(state, 'current-loading'); assert.equal(current.isCurrent(), true)
})
test('period inflows aggregate consistently while closing is a point in time', () => {
  const as = [arrival(1, '2026-11-01', 10), arrival(2, '2026-11-02', 20)]
  const es = [expense(1, '2026-11-01', 5, 100), expense(2, '2026-11-02', 7)]
  const d1 = calc(as, es, '2026-11-01', '2026-11-01').items[0]; const d2 = calc(as, es, '2026-11-02', '2026-11-02').items[0]
  const month = calc(as, es).items[0]; const year = calc(as, es, '2026-01-01', '2026-12-31').items[0]
  assert.equal(month.inflow, d1.inflow! + d2.inflow!); assert.equal(year.endStock, month.endStock); assert.equal(year.endStock, d2.endStock)
})
test('production outputs use the confirmed edited document independently of consumption', () => {
  const r = calc([], [{ id: 1, date: '2026-11-01', materials: {}, outputs: { Томат: { kg: 999 } }, balances: { report: { status: 'completed', balances: { start: { tomato: 100 } }, outputs: { Томат: { kg: 10, korobki: 2 } } } } }])
  assert.equal(r.outputs[0].quantity, 10); assert.equal(r.outputs[0].boxes, 2)
})
test('invalid output is unknown, and separate material usage rows aggregate once', () => {
  const r = calc([], [{ id: 1, date: '2026-11-01', materials: { Томат: 2, Томаты: 3 }, outputs: { Томат: { kg: 'bad' } }, balances: { start: { tomato: 100 } } }])
  assert.equal(r.items[0].outflow, 5); assert.equal(r.outputs[0].quantity, null)
  assert.ok(r.issues.some(i => i.code === 'INVALID_OUTPUT'))
})
test('future clock time today is not an actual receipt', () => {
  const r = calc([{ ...arrival(1, '2026-11-30', 100), arrivalTime: '23:59' }], [expense(1, '2026-11-30', 0, 0)])
  assert.equal(r.items[0].inflow, 0); assert.ok(r.issues.some(i => i.code === 'FUTURE_ACTUAL'))
})
test('different same-day FIFO costs need real receipt ordering', () => {
  const r = calc([arrival(1, '2026-11-01', 10), arrival(2, '2026-11-01', 10)], [expense(1, '2026-11-01', 15, 0)], '2026-11-01', '2026-11-01', [price(1, '2026-11-01', 1), price(2, '2026-11-01', 2)])
  assert.equal(r.items[0].endStock, 5); assert.equal(r.items[0].sum, null); assert.ok(r.issues.some(i => i.code === 'FIFO_ORDER_UNVERIFIED'))
})

const identity = (name: string) => inventoryMeta(name).canonicalId

test('receipt price: arrival without supplier still needs date+product+batch+exact qty and a single act', () => {
  const a = { ...arrival(1, '2026-11-01', 10), supplier: '' }
  assert.equal(matchReceiptCost(a, [price(1, '2026-11-01', 3)], identity, [a]).price, 3)
  assert.equal(matchReceiptCost(a, [{ ...price(1, '2026-11-01', 3), warehouseKg: 9 }], identity, [a]).status, 'AMBIGUOUS')
  assert.equal(matchReceiptCost(a, [price(1, '2026-11-01', 3), { ...price(1, '2026-11-01', 4), id: 2 }], identity, [a]).status, 'AMBIGUOUS')
})

test('receipt price: shop batch numbering differs from the act -> unique date+product+exact qty act is used', () => {
  const a = { ...arrival(1, '2026-11-01', 10), batch: '1' } // act carries batch "B1"
  const r = matchReceiptCost(a, [price(1, '2026-11-01', 3)], identity, [a])
  assert.equal(r.price, 3)
  assert.equal(r.reason, 'PRODUCT_DATE_SUPPLIER_QUANTITY')
  // quantity must still be exact
  assert.equal(matchReceiptCost({ ...a, quantity: 11 }, [price(1, '2026-11-01', 3)], identity, [a]).status, 'MISSING')
  // two acts with that quantity -> no price
  assert.equal(matchReceiptCost(a, [price(1, '2026-11-01', 3), { ...price(2, '2026-11-01', 3) }], identity, [a]).status, 'AMBIGUOUS')
  // an act that does carry the arrival's batch keeps priority (quantity mismatch is not overridden)
  const withBatch = { ...price(5, '2026-11-01', 7), batchNumber: '1', warehouseKg: 9 }
  assert.equal(matchReceiptCost(a, [withBatch, price(1, '2026-11-01', 3)], identity, [a]).reason, 'QUANTITY_MISMATCH')
})

test('receipt price: supplier legal-form suffix is ignored, a different supplier is not', () => {
  const act = { ...price(1, '2026-11-01', 3), supplierName: 'ECO-GROW' }
  const a = { ...arrival(1, '2026-11-01', 10), supplier: "ECO-GROW MAS'ULIYATI CHEKLANGAN JAMIYAT" }
  assert.equal(matchReceiptCost(a, [act], identity, [a]).price, 3)
  assert.equal(matchReceiptCost({ ...a, supplier: 'Zarkent polimer' }, [act], identity, [a]).status, 'MISSING')
})

test('supplier lookup key ignores case, punctuation and legal form', () => {
  assert.equal(supplierLookupKey('eco grow'), supplierLookupKey("ECO-GROW MAS'ULIYATI CHEKLANGAN JAMIYAT"))
  assert.equal(supplierLookupKey('OOO SELEN LUX'), supplierLookupKey('SELEN LUX'))
  assert.notEqual(supplierLookupKey('Zarkent polimer'), supplierLookupKey('SELEN LUX'))
})
