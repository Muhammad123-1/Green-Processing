import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CONTROL_POINTS,
  PACK_SPECS,
  effectiveStatus,
  emptyJournals,
  fillSlots,
  journalGroupOf,
  packSuggestion,
  prefillFromJournals,
  saveProblems,
  suggestStatus,
  summarize,
  toGrams,
} from '../src/lib/dailyChecklist'

const point = (n: number) => CONTROL_POINTS.find((p) => p.n === n)!

test('journal product names (Latin and Cyrillic, with batch noise) map to plan groups', () => {
  assert.equal(journalGroupOf('Aysberg Salati 1kg Adashova munira'), 'iceberg')
  assert.equal(journalGroupOf('Айсберг20'), 'iceberg')
  assert.equal(journalGroupOf('Tomat -Xosil vodiysi-partiya 38'), 'tomato')
  assert.equal(journalGroupOf('Тамат партия 7'), 'tomato')
  assert.equal(journalGroupOf('KouslouSalati 500g'), 'koul')
  assert.equal(journalGroupOf('Коулслоу15'), 'koul')
  assert.equal(journalGroupOf('Luk& Salati 500g'), 'onion')
  assert.equal(journalGroupOf('Пиёз 6'), 'onion')
  assert.equal(journalGroupOf('Piyoz Salati 500g'), 'onion')
  assert.equal(journalGroupOf('Ананас'), null)
})

test('weights typed as kg or grams become grams', () => {
  assert.equal(toGrams(1), 1000)
  assert.equal(toGrams(0.5), 500)
  assert.equal(toGrams(1.005), 1005)
  assert.equal(toGrams(505), 505)
  assert.equal(toGrams(0), null)
  assert.equal(toGrams(null), null)
})

test('timed journal values go to the nearest free slot', () => {
  const slots = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00']
  assert.deepEqual(fillSlots(slots, [{ time: '10:10', value: 2.4 }, { time: '16:00', value: 6.3 }]), [null, 2.4, null, null, 6.3, null])
  // two readings near the same slot: the second takes the next nearest free one
  assert.deepEqual(fillSlots(slots, [{ time: '14:00', value: 1 }, { time: '14:20', value: 2 }]), [null, null, null, 1, 2, null])
})

test('a new checklist starts empty: nothing is made up, nothing is OK by default', () => {
  const j = emptyJournals()
  assert.deepEqual(prefillFromJournals(j, {}), {})
  for (const p of CONTROL_POINTS) assert.equal(effectiveStatus(p, {}, j), null, `point ${p.n}`)
  assert.equal(saveProblems({}, j).unchecked.length, CONTROL_POINTS.length)
})

test('journals fill the readings and the worst weight is taken', () => {
  const j = emptyJournals()
  j.disinfection = [{ time: '10:10', ppm: 65, temp: 2.4, ok: true }]
  j.fssc = [
    { time: '09:00', product: 'Aysberg 1kg', nominalG: 1000, actualG: 1004, seal: true, metal: true, ok: true },
    { time: '11:00', product: 'Aysberg 1kg', nominalG: 1000, actualG: 1012, seal: true, metal: true, ok: true },
    { time: '11:30', product: 'Коулслоу', nominalG: 500, actualG: 503, seal: true, metal: true, ok: true },
  ]
  j.calibration = [{ time: '14:00', product: 'Айсберг Adashova', mm: 5, ok: true }]
  j.process = [{ time: '09:00', gpTemp: 3.1, ok: true }, { time: '15:00', gpTemp: 5.3, ok: true }]
  const f = prefillFromJournals(j, {})
  assert.equal(f.dezTemp2, '2.4')
  assert.equal(f.dezChlorine2, '65')
  assert.equal(f.weight1kg, '1012')
  assert.equal(f.weight500g, '503')
  assert.equal(f.cuttingSize, 'Aysberg 5')
  assert.equal(f.fgStoreTemp, '3.1')
  assert.equal(f.fgStoreTemp2, '5.3')
  // a field the inspector already typed is not overwritten
  assert.equal(prefillFromJournals(j, { weight1kg: '1000' }).weight1kg, undefined)
})

test('status is suggested from the norm and the journal flags', () => {
  const j = emptyJournals()
  assert.equal(suggestStatus(point(4), { dezTemp1: '+2' }, j), true)
  assert.equal(suggestStatus(point(4), { dezTemp1: '+2', dezTemp2: '6,5' }, j), false)
  assert.equal(suggestStatus(point(10), { weight1kg: '1012' }, j), false)
  assert.equal(suggestStatus(point(10), { weight500g: '505' }, j), true)
  // chlorine: the journal's norm, 50…100 ppm
  assert.equal(suggestStatus(point(5), { dezChlorine1: '80' }, j), true)
  assert.equal(suggestStatus(point(5), { dezChlorine1: '300' }, j), false)
  j.disinfection = [{ time: '10:00', ppm: 0.03, temp: 2, ok: false }]
  assert.equal(suggestStatus(point(5), {}, j), false)
  // ticks: metal detector passes only when all three test pieces were detected
  assert.equal(suggestStatus(point(12), { metalFe: true, metalNonFe: true }, emptyJournals()), null)
  assert.equal(suggestStatus(point(12), { metalFe: true, metalNonFe: true, metalSs: true }, emptyJournals()), true)
  // the inspector's own choice wins over the suggestion
  assert.equal(effectiveStatus(point(4), { dezTemp1: '9', dezTempOk: true }, emptyJournals()), true)
})

test('a failed point needs the action taken before saving', () => {
  const j = emptyJournals()
  const form: Record<string, any> = {}
  for (const p of CONTROL_POINTS) form[p.okKey] = true
  form.hygieneOk = false
  assert.deepEqual(saveProblems(form, j), { unchecked: [], noAction: [14] })
  form.hygieneAct = 'Xodim almashtirildi'
  assert.deepEqual(saveProblems(form, j), { unchecked: [], noAction: [] })
})

test('packing status per product comes from that product’s weight checks', () => {
  const iceberg = PACK_SPECS.find((s) => s.id === 'iceberg')!
  const j = emptyJournals()
  assert.equal(packSuggestion(iceberg, j).status, null)
  j.fssc = [{ time: '10:00', product: 'Айсберг20', nominalG: 1000, actualG: 1005, seal: true, metal: true, ok: true }]
  assert.deepEqual(packSuggestion(iceberg, j), { status: true, checks: 1, worstG: 1005 })
  j.fssc.push({ time: '11:00', product: 'Aysberg Salati 1kg', nominalG: 1000, actualG: 1015, seal: true, metal: true, ok: true })
  assert.equal(packSuggestion(iceberg, j).status, false)
})

test('archive summary counts OK, failed and unchecked points', () => {
  const s = summarize(JSON.stringify({ rawMaterialOk: true, dezTempOk: false, hygieneOk: true }))
  assert.equal(s.ok, 2)
  assert.equal(s.fail, 1)
  assert.equal(s.unchecked, CONTROL_POINTS.length - 3)
  assert.deepEqual(s.failed, ['Dezinfeksiya eritmasi harorati'])
  assert.equal(summarize('not json').unchecked, CONTROL_POINTS.length)
})
