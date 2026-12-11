import test from 'node:test'
import assert from 'node:assert/strict'
import { canDeleteDeskEntry, canWriteDesk, deskProductKey, deskProductName, deskRows, deskSums, isDeskGroup, parseDeleteReason, parseDeskProducts, parseDeskQty, type DeskEntry } from '../src/lib/productionDesk'

let id = 0
const entry = (groupId: string, kind: 'OUTPUT' | 'RAW', qty: number, at = '2026-12-09T05:00:00Z'): DeskEntry => ({
  id: ++id, date: '2026-12-09', groupId, product: groupId, kind, qty, unit: 'kg', note: null, createdBy: 'X', createdById: 5, createdAt: at,
})

const plan = [
  { id: 1, product: 'АЙСБЕРГ', groupId: 'iceberg', unit: 'kg', plannedQty: 2782, plannedRawQty: 3812.1, needs: [{ material: 'Салат Айсберг', canonicalId: 'c-iceberg', needKg: 3812.1 }] },
  { id: 2, product: 'ТОМАТЫ', groupId: 'tomato', unit: 'kg', plannedQty: 3412, plannedRawQty: null, needs: null },
  { id: 3, product: 'Лимон (уп)', groupId: 'lemon', unit: 'kg', plannedQty: 13 },
]

test('quantities typed by people: comma decimals, nothing negative or empty', () => {
  assert.equal(parseDeskQty('120,5'), 120.5)
  assert.equal(parseDeskQty(' 1 200 '), 1200)
  assert.equal(parseDeskQty('0'), null)
  assert.equal(parseDeskQty('-5'), null)
  assert.equal(parseDeskQty(''), null)
  assert.equal(parseDeskQty('abc'), null)
})

test('a day without entries: all of the plan is left, nothing made', () => {
  const { rows, totals } = deskRows(plan, [], { 'c-iceberg': 5247.3 })
  assert.deepEqual(totals, { plannedQty: 6207, producedQty: 0, leftQty: 6207, rawTakenQty: 0 })
  const ice = rows.find((r) => r.groupId === 'iceberg')!
  assert.equal(ice.leftQty, 2782)
  assert.equal(ice.progress, 0)
  assert.deepEqual(ice.stock, [{ material: 'Салат Айсберг', stockKg: 5247.3 }])
  // unknown stock stays unknown, never 0
  assert.equal(deskRows(plan, [], {}).rows.find((r) => r.groupId === 'iceberg')!.stock[0].stockKg, null)
})

test('entries through the day add up per product; what is left goes down', () => {
  const entries = [entry('iceberg', 'OUTPUT', 1000), entry('iceberg', 'OUTPUT', 500.5, '2026-12-09T09:30:00Z'), entry('iceberg', 'RAW', 1400), entry('tomato', 'OUTPUT', 3500)]
  const { rows, totals } = deskRows(plan, entries)
  const ice = rows.find((r) => r.groupId === 'iceberg')!
  assert.equal(ice.producedQty, 1500.5)
  assert.equal(ice.leftQty, 1281.5)
  assert.equal(ice.rawTakenQty, 1400)
  assert.equal(ice.lastAt, '2026-12-09T09:30:00.000Z')
  const tom = rows.find((r) => r.groupId === 'tomato')!
  assert.equal(tom.leftQty, 0)
  assert.equal(tom.overQty, 88)
  assert.equal(tom.progress, 1)
  assert.equal(totals.leftQty, 1281.5 + 0 + 13)
  assert.equal(totals.producedQty, 5000.5)
})

test('a product made without a plan line is listed after the planned ones, with no "left"', () => {
  const { rows, totals } = deskRows(plan, [entry('mint', 'OUTPUT', 2)])
  const mint = rows[rows.length - 1]
  assert.equal(mint.groupId, 'mint')
  assert.equal(mint.plannedQty, null)
  assert.equal(mint.leftQty, null)
  assert.equal(totals.plannedQty, 6207)
  assert.equal(totals.producedQty, 2)
})

test('planned products are ordered by what is left to make', () => {
  const { rows } = deskRows(plan, [entry('tomato', 'OUTPUT', 3000)])
  assert.deepEqual(rows.map((r) => r.groupId), ['iceberg', 'tomato', 'lemon'])
})

test('sums for closing the day', () => {
  assert.deepEqual(deskSums([entry('iceberg', 'OUTPUT', 100), entry('iceberg', 'RAW', 140), entry('iceberg', 'OUTPUT', 20.25)]), { iceberg: { outputKg: 120.3, rawKg: 140 } })
})

test('who may write and delete', () => {
  assert.equal(canWriteDesk('PRODUCTION'), true)
  assert.equal(canWriteDesk('WAREHOUSE'), false)
  assert.equal(canDeleteDeskEntry('PRODUCTION', 5, { createdById: 5 }), true)
  assert.equal(canDeleteDeskEntry('PRODUCTION', 6, { createdById: 5 }), false)
  assert.equal(canDeleteDeskEntry('DIRECTOR', 1, { createdById: 5 }), true)
  assert.equal(isDeskGroup('iceberg'), true)
  assert.equal(isDeskGroup('ananas'), false)
})

test('a struck-out entry stays listed but no longer counts', () => {
  const gone = { ...entry('iceberg', 'OUTPUT', 500), deletedAt: '2026-12-09T08:00:00Z', deletedBy: 'X', deleteReason: 'xato yozildi' }
  const { rows, totals } = deskRows(plan, [entry('iceberg', 'OUTPUT', 100), gone])
  assert.equal(rows.find((r) => r.groupId === 'iceberg')!.producedQty, 100)
  assert.equal(totals.producedQty, 100)
  assert.deepEqual(deskSums([entry('iceberg', 'RAW', 40), { ...entry('iceberg', 'RAW', 60), deletedAt: new Date() }]), { iceberg: { outputKg: 0, rawKg: 40 } })
})

test('a removal needs a real reason', () => {
  assert.equal(parseDeleteReason(''), null)
  assert.equal(parseDeleteReason('  1 '), null)
  assert.equal(parseDeleteReason('ab'), null)
  assert.equal(parseDeleteReason("noto'g'ri kg"), "noto'g'ri kg")
})

test('products the shop added show on the desk every day and are accepted for entries', () => {
  const saved = parseDeskProducts(JSON.stringify([{ groupId: 'custom-brokkoli', uz: 'Brokkoli', ru: 'Брокколи' }, { bad: 1 }]))
  assert.equal(saved.length, 1)
  const { rows, totals } = deskRows(plan, [], {}, saved)
  const b = rows.find((r) => r.groupId === 'custom-brokkoli')!
  assert.equal(b.plannedQty, null)
  assert.equal(b.producedQty, 0)
  assert.equal(totals.plannedQty, 6207)
  assert.equal(isDeskGroup('custom-brokkoli', saved), true)
  assert.equal(isDeskGroup('custom-brokkoli'), false)
  assert.equal(deskProductName('custom-brokkoli', 'uz', saved), 'Brokkoli')
  assert.equal(parseDeskProducts('not json').length, 0)
})

test('a new product name: known names keep their plan group, others get a custom key', () => {
  assert.equal(deskProductKey('Bodring'), 'cucumber')
  assert.equal(deskProductKey('Селдерей'), 'custom-селдерей')
  assert.equal(deskProductKey('Qizil karam'), 'custom-qizil-karam')
  assert.equal(deskProductKey('  '), null)
})
