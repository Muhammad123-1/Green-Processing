import test from 'node:test'
import assert from 'node:assert/strict'
import { planIssueNotices } from '../src/lib/planIssueBell'
import { addPlanIssue, confirmPlanIssues, handedOverSince, issuedOf, rejectPlanIssue, planMaterials, readPlanIssues, type PlanIssue } from '../src/lib/planIssue'

const issue = (key: string, qty: number, field = 'iceberg', at = '2026-12-12T05:00:00.000Z'): PlanIssue => ({ key, field, qty, at, by: 'Sklad', byId: 1 })

test('several handovers a day add up on top of what was already written', () => {
  const day = { materials: { Айсберг: 100, Пакет: 40 }, balances: { kitchen: { tomatoes: 3 } } }
  const a = addPlanIssue(day, issue('a', 50))!
  const b = addPlanIssue(a, issue('b', 25.5))!
  assert.equal(issuedOf(b, 'iceberg'), 175.5)
  assert.equal(issuedOf(b, 'bag'), 40, 'other columns stay')
  assert.deepEqual(b.balances.kitchen, { tomatoes: 3 }, 'the rest of the day stays')
  assert.deepEqual(readPlanIssues(b.balances).map((i) => i.qty), [50, 25.5])
})

test('the first handover creates the day, and the same press sent twice counts once', () => {
  const a = addPlanIssue(null, issue('a', 50))!
  assert.equal(issuedOf(a, 'iceberg'), 50)
  assert.equal(addPlanIssue(a, issue('a', 50)), null)
})

test('a material without a column is refused instead of being lost', () => {
  assert.throws(() => addPlanIssue(null, issue('a', 5, 'nothing')))
})

test('one row per raw material, and an unknown need is not shown as a number', () => {
  const need = (material: string, needKg: number) => ({ material, canonicalId: material, needKg })
  const rows = planMaterials([
    { groupId: 'iceberg', needs: [need('Айсберг', 100)] },
    { groupId: 'iceberg', needs: [need('Айсберг', 20.5)] },
    { groupId: 'onion', needs: null },
  ])
  assert.deepEqual(rows, [
    { field: 'iceberg', material: 'Айсберг', needKg: 120.5, partial: false },
    { field: 'onion', material: 'Лук', needKg: null, partial: false },
  ])
  const mixed = planMaterials([{ groupId: 'iceberg', needs: [need('Айсберг', 100)] }, { groupId: 'iceberg', needs: null }])
  assert.equal(mixed[0].needKg, 100)
  assert.equal(mixed[0].partial, true)
})

test('an issues page opened before a handover may not overwrite it', () => {
  const day = addPlanIssue(null, issue('a', 50))!
  assert.equal(handedOverSince(day.balances, '2026-12-12T04:59:00.000Z'), true)
  assert.equal(handedOverSince(day.balances, '2026-12-12T05:00:01.000Z'), false)
  assert.equal(handedOverSince(day.balances, undefined), true, 'a new row typed for a day that did not exist yet')
  assert.equal(handedOverSince({}, undefined), false)
})

test('production confirms only the named handovers; amounts stay and a second press changes nothing', () => {
  const day = addPlanIssue(addPlanIssue({ balances: { kitchen: { tomatoes: 3 } } }, issue('a', 50)), issue('b', 25))!
  const by = { at: '2026-12-12T06:00:00.000Z', name: 'Sex', id: 2 }
  const next = confirmPlanIssues(day.balances, ['a'], by)!
  assert.deepEqual(readPlanIssues(next).map((i) => [i.qty, i.confirmedBy]), [[50, 'Sex'], [25, undefined]])
  assert.deepEqual(next.kitchen, { tomatoes: 3 })
  assert.equal(confirmPlanIssues(next, ['a'], { ...by, name: 'Boshqa' }), null)
})

test('production is reminded until it confirms; only the giver is told afterwards', () => {
  const open = [issue('a', 50)]
  const done = [{ ...open[0], confirmedAt: '2026-12-12T06:00:00.000Z', confirmedBy: 'Sex' }]
  assert.ok('persistent' in planIssueNotices({ id: 2, role: 'PRODUCTION' }, open)[0])
  assert.equal(planIssueNotices({ id: 1, role: 'WAREHOUSE' }, open).length, 0)
  assert.equal(planIssueNotices({ id: 2, role: 'PRODUCTION' }, done).length, 0)
  assert.equal(planIssueNotices({ id: 1, role: 'WAREHOUSE' }, done).length, 1)
  assert.equal(planIssueNotices({ id: 9, role: 'WAREHOUSE' }, done).length, 0)
})

test('a refused handover leaves the issue once, is kept in the log and cannot be confirmed later', () => {
  const day = addPlanIssue(addPlanIssue({ materials: { Айсберг: 100 } }, issue('a', 50)), issue('b', 25))!
  const by = { at: '2026-12-12T06:00:00.000Z', name: 'Sex', id: 2, category: 'OTHER', note: '40 kg keldi' }
  const next = rejectPlanIssue(day, 'a', by)!
  assert.equal(issuedOf(next, 'iceberg'), 125)
  assert.equal(readPlanIssues(next.balances).length, 2)
  assert.equal(rejectPlanIssue(next, 'a', by), null, 'the second press takes nothing off')
  assert.equal(confirmPlanIssues(next.balances, ['a'], by), null)
  assert.equal(handedOverSince(next.balances, '2026-12-12T05:30:00.000Z'), true, 'an older page may not bring it back')
  const notice = planIssueNotices({ id: 1, role: 'WAREHOUSE' }, readPlanIssues(next.balances))
  assert.match(notice[0].message, /40 kg keldi/)
  assert.match(planIssueNotices({ id: 2, role: 'PRODUCTION' }, readPlanIssues(next.balances))[0].title, /\(1\)/)
})

test('a confirmed handover cannot be refused, and the issue never goes below zero', () => {
  const day = addPlanIssue(null, issue('a', 50))!
  const by = { at: '2026-12-12T06:00:00.000Z', name: 'Sex', id: 2, category: 'QUALITY', note: '' }
  assert.equal(rejectPlanIssue({ ...day, balances: confirmPlanIssues(day.balances, ['a'], by) }, 'a', by), null)
  assert.equal(issuedOf(rejectPlanIssue({ ...day, materials: { Айсберг: 30 } }, 'a', by), 'iceberg'), 0)
})
