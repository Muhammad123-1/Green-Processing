import test from 'node:test'
import assert from 'node:assert/strict'
import { addPlanIssue, handedOverSince, issuedOf, planMaterials, readPlanIssues, type PlanIssue } from '../src/lib/planIssue'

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
