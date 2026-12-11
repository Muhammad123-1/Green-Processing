import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildODataUrl, odataDate } from '../src/lib/onec/odata'
import { isEntityName, mirrorRow, parseOneCDate } from '../src/lib/onec/sync'

const BASE = 'https://1c.techstores.uz/demo/odata/standard.odata'

test('1C URL: Cyrillic name encoded, JSON, filter with spaces as %20', () => {
  const u = buildODataUrl(BASE + '/', 'Catalog_Номенклатура', { filter: 'DeletionMark eq false', select: ['Ref_Key', 'Code'], top: 10 })
  assert.ok(u.startsWith(BASE + '/Catalog_%D0%9D'))
  assert.equal(decodeURIComponent(u.split('?')[1]), "$format=json&$filter=DeletionMark eq false&$select=Ref_Key,Code&$top=10")
  assert.ok(!u.includes('+'))
})

test('1C URL: register Balance() and a single record keep / ( ) and quotes', () => {
  assert.ok(buildODataUrl(BASE, 'AccumulationRegister_ТоварыНаСкладах/Balance()').includes('/Balance()?'))
  const g = buildODataUrl(BASE, "Catalog_Номенклатура(guid'0b1a-11')")
  assert.ok(g.includes("(guid'0b1a-11')?"))
  assert.equal(buildODataUrl(BASE, ''), BASE + '/?%24format=json')
})

test('1C date literal', () => {
  assert.equal(odataDate('2026-12-01'), "datetime'2026-12-01T00:00:00'")
  assert.equal(odataDate('2026-12-01', true), "datetime'2026-12-01T23:59:59'")
})

test('1C dates are Tashkent time; the empty 0001 date is no date', () => {
  assert.equal(parseOneCDate('2026-12-01T10:00:00')?.toISOString(), '2026-12-01T05:00:00.000Z')
  assert.equal(parseOneCDate('0001-01-01T00:00:00'), null)
  assert.equal(parseOneCDate(''), null)
})

test('mirror row: catalog and document by Ref_Key; none without a key', () => {
  const c = mirrorRow({ Ref_Key: 'a-1', Code: '00012', Description: ' Olma ', DeletionMark: false })!
  assert.deepEqual([c.refKey, c.code, c.description, c.deletionMark, c.date, c.posted], ['a-1', '00012', 'Olma', false, null, null])
  const d = mirrorRow({ Ref_Key: 'd-1', Number: 'ПТ-15', Date: '2026-12-10T08:30:00', Posted: true, DeletionMark: true })!
  assert.deepEqual([d.number, d.posted, d.deletionMark], ['ПТ-15', true, true])
  assert.equal(mirrorRow({ Ref_Key: '00000000-0000-0000-0000-000000000000' }), null)
  assert.equal(mirrorRow({ Номенклатура_Key: 'x', КоличествоBalance: 3 }), null)
})

test('only 1C object names are accepted', () => {
  assert.ok(isEntityName('Document_ПоступлениеТоваровУслуг'))
  assert.ok(!isEntityName('Document_X?$top=1'))
  assert.ok(!isEntityName('../etc'))
})
