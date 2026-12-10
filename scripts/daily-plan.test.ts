import test from 'node:test'
import assert from 'node:assert/strict'
import { closeLine, computeCoverage, computeShortages, lastDayYieldBases, mergePlanLines, needsReason, overTake, packHeader, parsePlanWorkbook, parseRuDate, planGroupOf, rawNeedsFor, sheetDateRange } from '../src/lib/dailyPlan'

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

test('yield comes from the LAST day the product was made, not an average', () => {
  const bases = lastDayYieldBases(
    '2026-12-09',
    [
      { date: '2026-12-01', matrix: { 'Томаты': { 'Томаты целые': 100 } }, outputs: { 'Томаты целые': { kg: 90 } } },
      { date: '2026-12-04', matrix: { 'Томаты': { 'Томаты целые': 100 } }, outputs: { 'Томаты целые': { kg: 75 } } },
      { date: '2026-12-05', matrix: { 'Томаты': { 'Томаты целые': 100 } }, outputs: {} }, // no output: not a production day
      { date: '2026-12-09', matrix: { 'Томаты': { 'Томаты целые': 100 } }, outputs: { 'Томаты целые': { kg: 50 } } }, // the plan day itself
    ],
    []
  )
  assert.equal(bases.tomato.date, '2026-12-04')
  assert.equal(bases.tomato.source, 'REPORT')
  assert.equal(bases.tomato.yieldFraction, 0.75)
  // Excel: Томаты 1646 / 0,75 = 2194,7 from the dirty warehouse
  assert.deepEqual(rawNeedsFor('tomato', 1646, bases)?.map((n) => [n.material, n.needKg]), [['Томаты', 2194.7]])
  assert.equal(rawNeedsFor('iceberg', 40, bases), null) // never produced: unknown, not invented
  assert.equal(rawNeedsFor(null, 40, bases), null)
})

test('a later closed plan wins; Коул Слоу keeps the cabbage / carrot split of the report', () => {
  const bases = lastDayYieldBases(
    '2026-12-09',
    [{ date: '2026-12-04', matrix: { 'Капуста/Морковь': { 'Капуста': 85, 'Морковь': 15 } }, outputs: { 'Коул Слоу': { kg: 80 } } }],
    [
      { date: '2026-12-08', groupId: 'koul', actualQty: 70, rawUsedQty: 100 },
      { date: '2026-12-08', groupId: 'tomato', actualQty: 80, rawUsedQty: 100 },
    ]
  )
  assert.equal(bases.koul.source, 'PLAN_CLOSE')
  assert.equal(bases.koul.date, '2026-12-08')
  assert.deepEqual(rawNeedsFor('koul', 70, bases)?.map((n) => [n.material, n.needKg]), [['Капуста', 85], ['Морковь', 15]])
  assert.equal(bases.tomato.yieldFraction, 0.8)
  assert.deepEqual(rawNeedsFor('tomato', 80, bases)?.map((n) => [n.material, n.needKg]), [['Томаты', 100]])
})

test('a single raw material recorded only as "Приход в цех" counts (Лимон)', () => {
  const bases = lastDayYieldBases('2026-12-09', [{ date: '2026-12-04', matrix: { 'Лимон': { 'Приход в цех': 1.5 } }, outputs: { 'Лимон': { kg: 1.35 } } }], [])
  assert.equal(bases.lemon.date, '2026-12-04')
  assert.equal(Math.round(bases.lemon.yieldFraction * 100), 90)
})

test('greens: no yield, the plan kg is taken as is; mix salad 30/30/40', () => {
  const bases = lastDayYieldBases('2026-12-09', [], [])
  assert.deepEqual(rawNeedsFor('mint', 2, bases)?.map((n) => n.needKg), [2])
  assert.deepEqual(rawNeedsFor('mix', 47.7, bases)?.map((n) => [n.material, n.needKg]), [['Lollo Rosso', 14.3], ['Шпинат', 14.3], ['Руккола', 19.1]])
  assert.equal(planGroupOf('Айсберг очищенный'), 'leaf')
  assert.equal(bases.leaf.source, 'NO_LOSS')
})

test('pack headers carry the pack weight', () => {
  assert.deepEqual(packHeader('Микс салат 0,3'), { name: 'Микс салат', kg: 0.3 })
  assert.deepEqual(packHeader('Сельдерей 0,100гр'), { name: 'Сельдерей', kg: 0.1 })
  assert.deepEqual(packHeader('Мята не очищенная 0,2гр'), { name: 'Мята не очищенная', kg: 0.2 })
  assert.deepEqual(packHeader('Мята 200гр'), { name: 'Мята', kg: 0.2 })
  assert.equal(packHeader('Наименование ресторанов'), null)
})

test('greens order (restaurants in rows, packs) becomes kg', () => {
  const p = parsePlanWorkbook([
    sheet('Лист1', [
      ['№', 'Наименование ресторанов', 'Микс салат 0,3', 'Айсберг очищенный 0,5', 'Сельдерей 0,100гр', 'Мята не очищенная 0,2гр'],
      [1, 'Ривера', 5, 4],
      [2, 'Навои', 6, 4, null, 1],
      [8, 'Пойтахт'],
      [9, 'Статус', 7, null, 2, 1],
      ['ИТОГО:', null, 18, 8, 2, 2],
    ]),
  ] as any)
  assert.equal(p.source, 'PACKS')
  assert.equal(p.restaurantsCount, 3)
  const by = Object.fromEntries(p.lines.map((l) => [l.product, l]))
  assert.equal(by['Микс салат'].plannedQty, 5.4) // 18 packs x 0,3
  assert.equal(by['Айсберг очищенный'].plannedQty, 4)
  assert.equal(by['Сельдерей'].plannedQty, 0.2)
  assert.equal(by['Мята не очищенная'].plannedQty, 0.4)
  assert.equal(by['Микс салат'].groupId, 'mix')
  assert.equal(by['Микс салат'].restaurants[0].packs, 5)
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
  assert.deepEqual(closeLine({ plannedQty: 100, actualQty: 90, rawUsedQty: 120 }), { varianceQty: -10, brakQty: 30, brakPercent: 25, actualYieldPercent: 75, overTakePercent: null })
  assert.deepEqual(closeLine({ plannedQty: 100, actualQty: 110, rawUsedQty: null }), { varianceQty: 10, brakQty: null, brakPercent: null, actualYieldPercent: null, overTakePercent: null })
  // plan 1335 kg iceberg at 75% -> 1780 kg to take; 1900 taken -> 6,7% more than planned, real yield 70,3%
  const c = closeLine({ plannedQty: 1335, actualQty: 1335, rawUsedQty: 1900, plannedRawQty: 1780 })
  assert.equal(c.overTakePercent, 6.7)
  assert.equal(c.actualYieldPercent, 70.3)
  assert.equal(overTake(1700, 1780), -4.5)
  assert.equal(overTake(null, 1780), null)
})

test('coverage: stock against several plan days, net of what is on the way', () => {
  const need = (kg: number) => [{ material: 'Томаты', canonicalId: 'prod_tomato', needKg: kg }]
  const rows = computeCoverage(
    [
      { date: '2026-12-10', lines: [{ product: 'ТОМАТЫ', needs: need(1000) }] },
      { date: '2026-12-09', lines: [{ product: 'ТОМАТЫ', needs: need(1000) }, { product: 'Коул', needs: [{ material: 'Капуста', canonicalId: 'prod_cabbage_white', needKg: 50 }] }] },
      { date: '2026-12-11', lines: [{ product: 'ЛУК', needs: null }] },
    ],
    { prod_tomato: 1500, prod_cabbage_white: null },
    { prod_tomato: 200 }
  )
  const tom = rows.find((r) => r.canonicalId === 'prod_tomato')!
  assert.deepEqual(tom.days.map((d) => [d.date, d.needKg]), [['2026-12-09', 1000], ['2026-12-10', 1000], ['2026-12-11', 0]])
  assert.equal(tom.totalNeedKg, 2000)
  assert.equal(tom.coverDays, 1.5) // 1500 kg: the 9th fully, half of the 10th
  assert.equal(tom.firstShortDate, '2026-12-10')
  assert.equal(tom.needDate, '2026-12-10') // 1500 + 200 still short on the 10th
  assert.equal(tom.orderKg, 300)
  const cab = rows.find((r) => r.canonicalId === 'prod_cabbage_white')!
  assert.equal(cab.coverDays, null)
  assert.equal(cab.orderKg, null)
  const enough = computeCoverage([{ date: '2026-12-09', lines: [{ product: 'ТОМАТЫ', needs: need(100) }] }], { prod_tomato: 500 }, {})[0]
  assert.equal(enough.allCovered, true)
  assert.equal(enough.coverDays, 1)
  assert.equal(enough.orderKg, 0)
})

test('request workbook: Tashkent sheet less Ургенч (made with the regions), plus Tajikistan from the working', () => {
  const tashkent = sheet('30.10.2026', [
    [],
    [],
    [],
    [],
    [null, '30-31.10.2026'],
    ['Наименование', 'Файз', 'Чиланзар', 'Ургенч', 'UZKFCR39-Namangan Avto', 'Всего', 'асл кг'],
    ['Айсберг', 94, 150, 54, 20, 318, 999],
    ['Лимон', 4, null, null, null, 4],
    ['итого по рестор', 98, 150, 54, 20, 322],
    [],
    ['Наименование', ' Ташкент', 'грязни склад', '%', 'отход'],
    ['Айсберг', 264, 352, 0.75, 88],
    [' тожикистон  Айсберг ', 522, 696, 0.75],
    ['Огурцы тожикистон', 0],
  ])
  const p = parsePlanWorkbook([tashkent] as any)
  assert.equal(p.source, 'MATRIX')
  assert.equal(p.planDate, '2026-10-30')
  assert.equal(p.shipDate, '2026-10-31')
  const ice = p.lines.find((l) => l.groupId === 'iceberg')!
  // 94 + 150 + 20 (Ургенч 54 goes with the regions) + Tajikistan 522; the «асл кг» column is not a restaurant
  assert.equal(ice.plannedQty, 786)
  assert.deepEqual(ice.restaurants.find((r) => r.name === 'Ургенч'), { name: 'Ургенч', code: null, qty: 54, withRegions: true })
  assert.equal(ice.restaurants.find((r) => r.name.startsWith('UZKFCR39'))!.code, 'UZKFCR39')
  assert.equal(ice.restaurants.find((r) => r.name === 'Тожикистон')!.qty, 522)
  assert.equal(p.lines.find((l) => l.groupId === 'lemon')!.plannedQty, 4)
  assert.equal(p.lines.some((l) => l.groupId === 'cucumber'), false) // 0 ordered
})

test('request workbook: regions sheet keeps Ургенч and the KFC codes; the newest sheet is read first', () => {
  const regions = sheet('28.10.2026', [
    [],
    [null, null, 'Самарканд 1', 'Коканд', 'Ургенч', 'Общий итог'],
    [null, null, 'UZKFCR12', 'UZKFCR14', 'UZKFCR28'],
    [],
    [null, 'АЙСБЕРГ', 42, 46, 30, 118],
  ])
  const older = sheet('24.10.2026', [['Наименование', 'Файз', 'Чиланзар', 'Всего'], ['Айсберг', 1, 2, 3]])
  const p = parsePlanWorkbook([regions, older] as any)
  assert.equal(p.sheetName, '28.10.2026')
  assert.deepEqual(p.sheets!.map((x) => [x.name, x.regions]), [['28.10.2026', true], ['24.10.2026', false]])
  assert.equal(p.lines[0].plannedQty, 118)
  assert.deepEqual(p.lines[0].restaurants.map((r) => r.code), ['UZKFCR12', 'UZKFCR14', 'UZKFCR28'])
  assert.equal(parsePlanWorkbook([regions, older] as any, { sheet: '24.10.2026' }).lines[0].plannedQty, 3)
})

test('sheet labels: production day and shipment day', () => {
  assert.deepEqual(sheetDateRange('30-31.10.2026'), { planDate: '2026-10-30', shipDate: '2026-10-31' })
  assert.deepEqual(sheetDateRange('11,-12,09,2026'), { planDate: '2026-09-11', shipDate: '2026-09-12' })
  assert.deepEqual(sheetDateRange('31-1.07.2025'), { planDate: '2025-07-31', shipDate: '2025-08-01' })
  assert.equal(sheetDateRange('Лист1'), null)
})

test('adding the regions sheet to the Tashkent plan of the same day', () => {
  const base = [{ product: 'Айсберг', groupId: 'iceberg', canonicalId: 'x', unit: 'kg', plannedQty: 244, restaurants: [{ name: 'Файз', qty: 244 }, { name: 'Ургенч', qty: 54, withRegions: true }] }]
  const added = [
    { product: 'АЙСБЕРГ', groupId: 'iceberg', canonicalId: 'x', unit: 'kg', plannedQty: 84, restaurants: [{ name: 'Коканд', qty: 30 }, { name: 'Ургенч', qty: 54 }] },
    { product: 'ЛУК', groupId: 'onion', canonicalId: 'y', unit: 'kg', plannedQty: 5, restaurants: [{ name: 'Коканд', qty: 5 }] },
  ]
  const m = mergePlanLines(base, added)
  assert.equal(m.length, 2)
  assert.equal(m[0].product, 'Айсберг')
  assert.equal(m[0].plannedQty, 328)
  assert.deepEqual(m[0].restaurants.map((r) => r.name), ['Файз', 'Коканд', 'Ургенч']) // the greyed Ургенч gives way
  assert.equal(base[0].restaurants.length, 2) // input untouched
})
