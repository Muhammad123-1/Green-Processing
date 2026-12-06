import test from 'node:test'
import assert from 'node:assert/strict'
import { closeLine, computeShortages, groupYieldsFromDays, needsReason, parsePlanWorkbook, parseRuDate, planGroupOf, rawNeedsFor } from '../src/lib/dailyPlan'

function sheet(name: string, rows: unknown[][]) {
  return {
    name,
    rowCount: rows.length,
    getRow: (r: number) => {
      const vals = [undefined, ...(rows[r - 1] || [])]
      return { values: vals, getCell: (c: number) => ({ value: vals[c] }) }
    },
  }
}

test('parseRuDate reads the shipment date', () => {
  assert.equal(parseRuDate('Отгрузка: 9 декабря 2026'), '2026-12-09')
  assert.equal(parseRuDate('1 мая 2027'), '2027-05-01')
  assert.equal(parseRuDate('no date'), null)
})

test('product names map to production groups', () => {
  assert.equal(planGroupOf('АЙСБЕРГ'), 'iceberg')
  assert.equal(planGroupOf('ТОМАТЫ'), 'tomato')
  assert.equal(planGroupOf('ЛУК'), 'onion')
  assert.equal(planGroupOf('Коул-Слоу'), 'koul')
  assert.equal(planGroupOf('Лимон (уп)'), 'lemon')
  assert.equal(planGroupOf('Ананас'), null)
})

test('order rows are summed per product with restaurants', () => {
  const p = parsePlanWorkbook([
    sheet('Данные о заказах', [
      ['КФС', 'Отгрузка: 9 декабря 2026'],
      [],
      ['Дата отгрузки', '№ ресторана', 'Ресторан', 'Продукт', 'Количество', 'Ед. изм. 1С'],
      ['2026-12-09', 1, 'Файз', 'ТОМАТЫ', 80, 'кг'],
      ['2026-12-09', 2, 'Чиланзар', 'ТОМАТЫ', 120, 'кг'],
      ['2026-12-09', 2, 'Чиланзар', 'ЛУК', 2.5, ''],
      ['2026-12-09', 3, 'X', 'ЛУК', 0, 'кг'],
    ]),
  ] as any)
  assert.equal(p.source, 'ORDERS')
  assert.equal(p.shipDate, '2026-12-09')
  assert.equal(p.customer, 'KFC')
  assert.equal(p.restaurantsCount, 2)
  const tom = p.lines.find((l) => l.product === 'ТОМАТЫ')!
  assert.equal(tom.plannedQty, 200)
  assert.equal(tom.restaurants.length, 2)
  assert.equal(p.lines.find((l) => l.product === 'ЛУК')!.plannedQty, 2.5)
})

test('pivot sheet is used without order rows, total column wins', () => {
  const p = parsePlanWorkbook([
    sheet('Сводная', [
      ['КФС', 'Отгрузка: 9 декабря 2026'],
      ['Сумма'],
      ['Продукция', 'Файз', 'Чиланзар', 'Итого'],
      ['АЙСБЕРГ', 62, 90, 152],
      ['Общий итог', 62, 90, 152],
    ]),
  ] as any)
  assert.equal(p.source, 'SUMMARY')
  assert.equal(p.lines.length, 1)
  assert.equal(p.lines[0].plannedQty, 152)
  assert.equal(p.lines[0].groupId, 'iceberg')
})

test('raw need follows the real yield; no history = null (not invented)', () => {
  const y = groupYieldsFromDays([
    { matrix: { 'Томаты': { 'Томаты целые': 100 } }, outputs: { 'Томаты целые': { kg: 80 } } },
    { matrix: { 'Томаты': { 'Томаты целые': 100 } }, outputs: {} }, // no output: skipped
  ])
  assert.equal(y.tomato.days, 1)
  assert.deepEqual(rawNeedsFor('tomato', 40, y)?.map((n) => [n.material, n.needKg]), [['Томаты', 50]])
  assert.equal(rawNeedsFor('iceberg', 40, y), null)
  assert.equal(rawNeedsFor(null, 40, y), null)
})

test('shortages: unknown stock stays unknown', () => {
  const rows = computeShortages(
    [
      { product: 'ТОМАТЫ', needs: [{ material: 'Томаты', canonicalId: 'prod_tomato', needKg: 50 }] },
      { product: 'Коул', needs: [{ material: 'Капуста', canonicalId: 'prod_cabbage_white', needKg: 10 }] },
      { product: 'ЛУК', needs: [{ material: 'Лук', canonicalId: 'prod_onion_white', needKg: 5 }] },
    ],
    { prod_tomato: 30, prod_onion_white: 100 }
  )
  const by = Object.fromEntries(rows.map((r) => [r.canonicalId, r]))
  assert.equal(by.prod_tomato.shortageKg, 20)
  assert.equal(by.prod_cabbage_white.stockKg, null)
  assert.equal(by.prod_cabbage_white.shortageKg, null)
  assert.equal(by.prod_onion_white.shortageKg, 0)
})

test('end of day: reason rule and production brak', () => {
  assert.equal(needsReason(100, 100.5), false)
  assert.equal(needsReason(100, 98), true)
  assert.deepEqual(closeLine({ plannedQty: 100, actualQty: 90, rawUsedQty: 120 }), { varianceQty: -10, brakQty: 30, brakPercent: 25 })
  assert.deepEqual(closeLine({ plannedQty: 100, actualQty: 110, rawUsedQty: null }), { varianceQty: 10, brakQty: null, brakPercent: null })
})
