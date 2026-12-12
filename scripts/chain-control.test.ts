/** Rules of the confirmation chain (src/lib/chainControl.ts). Run: npx tsx --test scripts/chain-control.test.ts */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CHAINABLE_FIELDS,
  CHAIN_DEFAULTS as S,
  SMS_TEMPLATES,
  allowedResolutions,
  applyChainExpense,
  canAccept,
  canCancel,
  canIssue,
  canResolve,
  caseNumber,
  chainActiveOn,
  chainFieldOf,
  dedupeKey,
  deriveChainExpense,
  explanationSettled,
  groupsForField,
  handEditedChainFields,
  isBigDiff,
  isChainManagedGroup,
  isGsm7,
  isWithinTolerance,
  maskPhone,
  nextTransferState,
  normalizeUzPhone,
  parseChainSettings,
  parseQty,
  planEscalation,
  receiverRoleOf,
  renderSms,
  resolutionEffects,
  transferNumber,
  type CaseLike,
  type ExpenseTransfer,
  type SmsTemplate,
  type TransferAction,
  type TransitionCtx,
} from '../src/lib/chainControl'
import { autoBuildDayReport } from '../src/lib/shopReport'
import { hashPin, isPin, pinMatches } from '../src/lib/chainPin'

const NOON = new Date('2026-12-12T12:00:00+05:00')
const at = (min: number) => new Date(NOON.getTime() + min * 60_000)
const WHY = 'Qutilar ochilib, pomidor to‘kilgan'

const doc = (over: Partial<TransitionCtx['transfer']> = {}): TransitionCtx['transfer'] => ({
  status: 'IN_TRANSIT', receiverRole: 'PRODUCTION', issuedById: 1, receivedById: null, createdAt: NOON,
  issuedQuantity: 70, receivedQuantity: null, issuedUnit: 'kg', expenseField: 'tomatoes', ...over,
})
const act = (action: TransferAction, role: string, id: number, over: Partial<TransitionCtx> = {}) =>
  nextTransferState(action, { actor: { id, role }, transfer: doc(), settings: S, now: at(5), ...over })
const httpOf = (r: ReturnType<typeof act>) => (r.ok ? 200 : r.httpStatus)

test('tolerance: 1% but at least 0.2 kg; pieces must match exactly', () => {
  assert.equal(isWithinTolerance(70, 69.4, 'kg', S), true)
  assert.equal(isWithinTolerance(70, 69.3, 'кг', S), true) // exactly 1%: no floating point surprise
  assert.equal(isWithinTolerance(70, 69, 'kg', S), false)
  assert.equal(isWithinTolerance(70, 71, 'kg', S), false)
  assert.equal(isWithinTolerance(5, 4.85, 'kg', S), true)
  assert.equal(isWithinTolerance(5, 4.75, 'kg', S), false)
  assert.equal(isWithinTolerance(1000, 999, 'шт', S), false)
  assert.equal(isWithinTolerance(1000, 1000, 'dona', S), true)
  const own = parseChainSettings({ tolerance: { perField: { lemon: { share: 0.05 } } } })
  assert.equal(isWithinTolerance(100, 96, 'kg', own, 'lemon'), true)
  assert.equal(isWithinTolerance(100, 96, 'kg', own, 'onion'), false)
})

test('who may do what: the giver never confirms for the receiver', () => {
  assert.equal(canIssue({ id: 1, role: 'WAREHOUSE' }), true)
  for (const role of ['PRODUCTION', 'KITCHEN', 'DIRECTOR', 'ADMIN', 'SUPPLIER']) assert.equal(canIssue({ id: 1, role }), false)
  const shop = doc()
  const kitchen = doc({ receiverRole: 'KITCHEN' })
  assert.equal(canAccept({ id: 2, role: 'PRODUCTION' }, shop), true)
  assert.equal(canAccept({ id: 2, role: 'KITCHEN' }, shop), false)
  assert.equal(canAccept({ id: 2, role: 'PRODUCTION' }, kitchen), false)
  assert.equal(canAccept({ id: 2, role: 'KITCHEN' }, kitchen), true)
  for (const role of ['DIRECTOR', 'ADMIN', 'WAREHOUSE']) assert.equal(canAccept({ id: 9, role }, shop), false)
  for (const role of ['ADMIN', 'PRODUCTION']) assert.equal(httpOf(act('accept', role, 1, { qty: 70 })), 403) // id 1 issued it
  assert.equal(canAccept({ id: null, role: 'PRODUCTION' }, shop), false)
  assert.equal(receiverRoleOf('SEX'), 'PRODUCTION')
  assert.equal(receiverRoleOf('ZAGOTOVKA'), 'PRODUCTION')
  assert.equal(receiverRoleOf('OSHXONA'), 'KITCHEN')
})

test('accepting: equal → ACCEPTED, a difference needs a reason and opens a case', () => {
  assert.deepEqual(act('accept', 'PRODUCTION', 2, { qty: 70 }), { ok: true, status: 'ACCEPTED', caseKind: null })
  const silent = act('accept', 'PRODUCTION', 2, { qty: 60 })
  assert.ok(!silent.ok && silent.httpStatus === 400 && silent.code === 'REASON_REQUIRED')
  // blind weighing: the refusal tells neither the issued figure nor the size of the difference
  assert.ok(!silent.ok && !/70|60/.test(silent.error) && !/\b10 kg/.test(silent.error))
  assert.equal(httpOf(act('accept', 'PRODUCTION', 2, { qty: 60, reason: '..........' })), 400)
  assert.deepEqual(act('accept', 'PRODUCTION', 2, { qty: 60, reason: WHY }), { ok: true, status: 'DISCREPANCY', caseKind: 'TRANSFER_QTY' })
  for (const qty of [0, null, -5, NaN]) assert.equal(httpOf(act('accept', 'PRODUCTION', 2, { qty })), 400)
})

test('final documents do not change', () => {
  for (const status of ['ACCEPTED', 'DISCREPANCY', 'REJECTED', 'CANCELLED']) {
    for (const action of ['accept', 'reject', 'cancel', 'confirmIssue', 'disputeClaim'] as const) {
      for (const role of ['PRODUCTION', 'DIRECTOR', 'WAREHOUSE']) assert.equal(httpOf(act(action, role, 2, { transfer: doc({ status }), qty: 70, reason: WHY, category: 'OTHER' })), 409)
    }
  }
})

test('refusing needs a category and a reason', () => {
  assert.equal(httpOf(act('reject', 'PRODUCTION', 2, { reason: WHY })), 400)
  assert.equal(httpOf(act('reject', 'PRODUCTION', 2, { category: 'QUALITY' })), 400)
  assert.deepEqual(act('reject', 'PRODUCTION', 2, { category: 'QUALITY', reason: WHY }), { ok: true, status: 'REJECTED', caseKind: 'TRANSFER_REJECTED' })
})

test('cancelling: the issuer within the window, the director any time while it waits', () => {
  const issuer = { id: 1, role: 'WAREHOUSE' }
  assert.equal(canCancel(issuer, doc(), S, at(15)), true)
  assert.equal(canCancel(issuer, doc(), S, at(16)), false)
  assert.equal(canCancel({ id: 5, role: 'WAREHOUSE' }, doc(), S, at(1)), false)
  assert.equal(httpOf(act('cancel', 'WAREHOUSE', 1, { now: at(20), reason: WHY })), 403)
  assert.equal(httpOf(act('cancel', 'DIRECTOR', 9, { now: at(600), reason: WHY })), 200)
  assert.equal(httpOf(act('cancel', 'DIRECTOR', 9, { now: at(600) })), 400)
})

test('a claim is confirmed by the warehouse, not by the claimant', () => {
  const claim = doc({ status: 'CLAIMED', issuedById: null, issuedQuantity: null, receivedById: 2, receivedQuantity: 20 })
  assert.equal(httpOf(act('confirmIssue', 'PRODUCTION', 2, { transfer: claim, qty: 20 })), 403)
  assert.equal(httpOf(act('confirmIssue', 'WAREHOUSE', 2, { transfer: claim, qty: 20 })), 403) // the same person, another role
  assert.deepEqual(act('confirmIssue', 'WAREHOUSE', 1, { transfer: claim, qty: 20 }), { ok: true, status: 'ACCEPTED', caseKind: null })
  assert.deepEqual(act('confirmIssue', 'WAREHOUSE', 1, { transfer: claim, qty: 15 }), { ok: true, status: 'DISCREPANCY', caseKind: 'TRANSFER_QTY' })
  assert.deepEqual(act('disputeClaim', 'WAREHOUSE', 1, { transfer: claim, reason: WHY }), { ok: true, status: 'DISCREPANCY', caseKind: 'CLAIM_DISPUTED' })
  assert.equal(httpOf(act('accept', 'PRODUCTION', 3, { transfer: claim, qty: 20 })), 409)
})

const kase = (over: Partial<CaseLike> = {}): CaseLike => ({
  kind: 'TRANSFER_QTY', status: 'OPEN', issuedQty: 70, receivedQty: 60, issuerUserId: 1, receiverUserId: 2,
  issuerExplanation: null, issuerConfirmedReturn: false, explainDueAt: at(240), ...over,
})

test('the director decides, unless they are a side of the case', () => {
  assert.equal(canResolve({ id: 9, role: 'DIRECTOR' }, kase()), true)
  assert.equal(canResolve({ id: 1, role: 'DIRECTOR' }, kase()), false)
  assert.equal(canResolve({ id: 2, role: 'DIRECTOR' }, kase()), false)
  assert.equal(canResolve({ id: 9, role: 'ADMIN' }, kase()), false)
  assert.equal(explanationSettled(kase(), at(239)), false)
  assert.equal(explanationSettled(kase(), at(240)), true)
  assert.equal(explanationSettled(kase({ issuerExplanation: WHY }), at(1)), true)
})

test('decisions in numbers', () => {
  assert.deepEqual(resolutionEffects(kase(), 'ISSUER_ERROR'), { warehouseQty: 60, shopQty: 60, lossQty: 0, effectiveQty: 60, deskQty: 60 })
  assert.deepEqual(resolutionEffects(kase(), 'RECEIVER_ERROR'), { warehouseQty: 70, shopQty: 70, lossQty: 0, effectiveQty: 70, deskQty: 70 })
  assert.deepEqual(resolutionEffects(kase(), 'LOSS', { lossType: 'NATURAL' }), { warehouseQty: 70, shopQty: 60, lossQty: 10, effectiveQty: 70, deskQty: 60 })
  assert.ok('error' in resolutionEffects(kase(), 'LOSS', {}))
  assert.ok('error' in resolutionEffects(kase(), 'LOSS', { lossType: 'RESPONSIBLE' }))
  assert.ok('error' in resolutionEffects(kase({ issuedQty: 60, receivedQty: 70 }), 'LOSS', { lossType: 'NATURAL' }))
  assert.ok('error' in resolutionEffects(kase(), 'RETURNED'))
  const refused = kase({ kind: 'TRANSFER_REJECTED', receivedQty: 0 })
  assert.ok('error' in resolutionEffects(refused, 'RETURNED')) // the warehouse has not confirmed the return
  assert.deepEqual(resolutionEffects({ ...refused, issuerConfirmedReturn: true }, 'RETURNED'), { warehouseQty: 0, shopQty: 0, lossQty: 0, effectiveQty: 0, deskQty: null })
  assert.deepEqual(allowedResolutions(refused), ['ISSUER_ERROR', 'RECEIVER_ERROR', 'LOSS'])
  // a disputed claim: the warehouse says 0, the shop 20
  const claim = kase({ kind: 'CLAIM_DISPUTED', issuedQty: 0, receivedQty: 20 })
  assert.equal((resolutionEffects(claim, 'ISSUER_ERROR') as any).effectiveQty, 20)
  assert.deepEqual(resolutionEffects(claim, 'RECEIVER_ERROR'), { warehouseQty: 0, shopQty: 0, lossQty: 0, effectiveQty: 0, deskQty: null })
})

test('escalation ladder: 30 → 60 → 120 minutes, then silence', () => {
  const task = (escalationLevel: number, over = {}) => ({ step: 'ACCEPT', status: 'OPEN', createdAt: NOON, escalationLevel, ...over })
  assert.equal(planEscalation(task(0), S, at(29)), null)
  const l1 = planEscalation(task(0), S, at(30))
  assert.deepEqual(l1, { kind: 'SEND', level: 1, recipients: ['ASSIGNEE'], channels: ['TELEGRAM', 'SMS'], nextActionAt: at(60) })
  assert.equal(planEscalation(task(1), S, at(59)), null) // the cron may run every minute: level 1 is not repeated
  assert.deepEqual((planEscalation(task(1), S, at(60)) as any).recipients, ['ROLE_LEAD', 'ISSUER'])
  const l3 = planEscalation(task(2), S, at(120)) as any
  assert.deepEqual([l3.recipients, l3.nextActionAt], [['DIRECTOR'], null])
  assert.equal(planEscalation(task(3), S, at(5000)), null)
  for (const status of ['DONE', 'CANCELLED']) assert.equal(planEscalation(task(0, { status }), S, at(500)), null)
})

test('at night only the first reminder goes out; the rest wait for 06:00', () => {
  const created = new Date('2026-12-12T22:30:00+05:00')
  const later = (min: number) => new Date(created.getTime() + min * 60_000)
  const task = (escalationLevel: number) => ({ step: 'ACCEPT', status: 'OPEN', createdAt: created, escalationLevel })
  assert.equal(planEscalation(task(0), S, later(30))!.kind, 'SEND')
  for (const level of [1, 2]) {
    const p = planEscalation(task(level), S, later(130))
    assert.equal(p!.kind, 'POSTPONE')
    assert.equal(p!.nextActionAt!.toISOString(), new Date('2026-12-13T06:00:00+05:00').toISOString())
  }
  assert.equal(planEscalation(task(1), S, new Date('2026-12-13T06:00:00+05:00'))!.kind, 'SEND')
})

test('one message per task, level, person and channel', () => {
  const keys = [[1, 'L1', 5, 'SMS'], [1, 'L1', 5, 'TELEGRAM'], [1, 'L2', 5, 'SMS'], [1, 'L1', 6, 'SMS'], [2, 'L1', 5, 'SMS']].map((k) => dedupeKey('task', ...k))
  assert.equal(new Set(keys).size, keys.length)
  assert.equal(dedupeKey('task', 1, 'L1', 5, 'SMS'), keys[0])
})

test('phones', () => {
  assert.equal(normalizeUzPhone('+998 90 123-45-67'), '998901234567')
  assert.equal(normalizeUzPhone('901234567'), '998901234567')
  for (const bad of ['12345', '', null, undefined, '+7 900 123-45-67']) assert.equal(normalizeUzPhone(bad), null)
  assert.equal(maskPhone('998901234567'), '998 90 *** ** 67')
  assert.equal(maskPhone('12345'), null)
})

test('SMS: plain Latin, one message with usual values', () => {
  const vars = {
    no: 'TR-2026-000123', caseNo: 'FR-2026-000001', material: 'ТОМАТЫ', qty: 1270.5, unit: 'kg', min: 120, hours: 24, issued: 1270.5, received: 1260.5, diff: 10,
    issuer: 'Йўлдошев Шоҳжаҳон Ғайратович', receiver: "Qo‘chqorova Gulʼnora Oʻktamovna", receiverRole: 'Oshxona',
  }
  for (const key of Object.keys(SMS_TEMPLATES) as SmsTemplate[]) {
    const r = renderSms(key, vars)
    assert.ok(r.isGsm7, `${key}: ${r.text}`)
    assert.ok(r.text.length <= 160 && r.segments === 1, `${key}: ${r.text.length}`)
    assert.ok(!/[{}а-яё‘’ʻʼ]/i.test(r.text), r.text)
  }
  assert.match(renderSms('DIFF_ALERT', vars).text, /tomat/i)
  assert.ok(!renderSms('ACCEPT_REMINDER_BLIND', vars).text.includes('1270'))
  assert.equal(isGsm7('o‘zbek'), false)
})

// ------------------------------------------------------------------------------------- the day's issues
const ON = parseChainSettings({ enabled: true, chainStartDate: '2026-12-10' })
const D = '2026-12-12'
const moved = (over: Partial<ExpenseTransfer>): ExpenseTransfer => ({ expenseField: 'tomatoes', receiverRole: 'PRODUCTION', workDate: D, status: 'ACCEPTED', effectiveQty: 70, ...over })

test('the issues are the sum of the documents', () => {
  const got = deriveChainExpense(
    [
      moved({}),
      moved({ status: 'IN_TRANSIT', effectiveQty: 10 }),
      moved({ status: 'DISCREPANCY', effectiveQty: 60.5 }), // the decided figure, not the issued one
      moved({ status: 'CANCELLED', effectiveQty: 500 }),
      moved({ status: 'CLAIMED', effectiveQty: null }), // not the warehouse's word yet
      moved({ workDate: '2026-12-11' }),
      moved({ expenseField: null }),
      moved({ expenseField: 'onion', effectiveQty: 12 }),
      moved({ receiverRole: 'KITCHEN', effectiveQty: 5 }),
    ],
    D,
    ON
  )
  assert.deepEqual(got, { materials: { ТОМАТЫ: 140.5, Лук: 12 }, kitchen: { tomatoes: 5 } })
})

test('columns outside the chain stay; an emptied chain column disappears', () => {
  const before = { materials: { Томаты: 999, Лук: 3, Пакет: 400, 'Неизвестное': 7 }, balances: { report: { a: 1 }, kitchen: { meat: 4, tomatoes: 50, totalKg: 54 } } }
  const { materials, balances } = applyChainExpense(before, { materials: { ТОМАТЫ: 70 }, kitchen: { tomatoes: 5, mint: 1, rukkola: 2 } }, ON)
  assert.deepEqual(materials, { ТОМАТЫ: 70, Пакет: 400, 'Неизвестное': 7, КУХНЯ: 12 })
  assert.equal(balances.kitchen.tomatoes, 5)
  assert.equal(balances.kitchen.greens, 3)
  assert.equal(balances.kitchen.meat, 4)
  assert.equal(balances.kitchen.totalKg, 12)
  assert.deepEqual(balances.report, { a: 1 })
  assert.equal(before.materials['Томаты'], 999) // the stored object itself is not touched
  // running it twice changes nothing: no document is ever counted twice
  assert.deepEqual(applyChainExpense({ materials, balances }, { materials: { ТОМАТЫ: 70 }, kitchen: { tomatoes: 5, mint: 1, rukkola: 2 } }, ON), { materials, balances })
})

test('stock goes down by exactly the documents: once, and back when the decision lowers them', () => {
  const day = (docs: ExpenseTransfer[], row: any = {}) => {
    const next = applyChainExpense(row, deriveChainExpense(docs, D, ON), ON)
    const report = autoBuildDayReport(D, [{ date: D, nomenclature: 'Томат', quantity: 100 }], next, { tomato: 50, lemon: 30 }).report
    return { row: { ...next, balances: { ...next.balances, report } }, end: report.balances.end as Record<string, number> }
  }
  const issued = day([moved({}), moved({ receiverRole: 'KITCHEN', effectiveQty: 5 })])
  assert.equal(issued.end.tomato, 75) // 50 + 100 − 70 − 5
  assert.equal(issued.end.lemon, 30) // the kitchen's tomatoes are not taken from the lemons
  const decided = day([moved({ status: 'DISCREPANCY', effectiveQty: 60 })], issued.row)
  assert.equal(decided.end.tomato, 90)
  const cancelled = day([moved({ status: 'CANCELLED', effectiveQty: 0 })], decided.row)
  assert.equal(cancelled.end.tomato, 150) // a real 0, not the previous report's figure
})

test('days without documents are reported exactly as before', () => {
  const row = { materials: { ТОМАТЫ: 20, Лимон: 3, КУХНЯ: 4 } }
  const r = autoBuildDayReport(D, [], row, { tomato: 50, lemon: 30 })
  assert.equal(r.report.balances.end.tomato, 30)
  assert.equal(r.report.balances.end.lemon, 23)
  assert.equal(r.summary.lemon.expense, 7)
})

test('a chain column cannot be changed by hand; an untouched or missing one is fine', () => {
  const stored = { tomatoes: 70, onion: 0, bag: 400 }
  assert.deepEqual(handEditedChainFields(stored, { tomatoes: '70', onion: '', bag: 5 }, ON.chainFields), [])
  assert.deepEqual(handEditedChainFields(stored, { tomatoes: 71 }, ON.chainFields), ['tomatoes'])
  assert.deepEqual(handEditedChainFields(stored, { onion: 2 }, ON.chainFields), ['onion'])
  assert.deepEqual(handEditedChainFields(stored, {}, ON.chainFields), [])
})

// ------------------------------------------------------------------------------------------------ settings
test('settings: off by default, broken values fall back', () => {
  assert.deepEqual(parseChainSettings(null), S)
  assert.deepEqual(parseChainSettings('{broken'), S)
  assert.deepEqual(parseChainSettings(JSON.stringify(S)), S)
  assert.equal(S.enabled, false)
  assert.equal(S.smsMode, 'DRY_RUN')
  const p = parseChainSettings({ enabled: 'yes', smsMode: 'live', chainFields: ['tomatoes', 'xxx'], ladder: { ACCEPT: [{ afterMin: 60, to: ['ASSIGNEE'], channels: ['SMS'] }, { afterMin: 30, to: ['DIRECTOR'], channels: ['SMS'] }] }, leads: { PRODUCTION: [3, 3, 'a', -1] } })
  assert.equal(p.enabled, false)
  assert.equal(p.smsMode, 'DRY_RUN')
  assert.deepEqual(p.chainFields, ['tomatoes'])
  assert.deepEqual(p.ladder.ACCEPT, S.ladder.ACCEPT)
  assert.deepEqual(p.leads.PRODUCTION, [3])
  assert.equal(chainActiveOn(S, D), false)
  assert.equal(chainActiveOn(ON, '2026-12-09'), false)
  assert.equal(chainActiveOn(ON, '2026-12-10'), true)
})

test('materials: every chain field has one product line, names resolve, others stay out', () => {
  for (const f of CHAINABLE_FIELDS) {
    assert.equal(chainFieldOf(f), f)
    assert.equal(groupsForField(f).length, 1, f)
  }
  assert.equal(chainFieldOf('Томат'), 'tomatoes')
  assert.equal(chainFieldOf('лук салатный белый'), 'onion')
  for (const other of ['Айсберг (листовой)', 'Пакет', 'Капуста Красная', '', null]) assert.equal(chainFieldOf(other), null)
  assert.equal(isChainManagedGroup('koul', S), true)
  assert.equal(isChainManagedGroup('koul', parseChainSettings({ chainFields: ['cabbage'] })), false)
  assert.equal(isChainManagedGroup('leaf', S), false)
  assert.equal(isChainManagedGroup('custom-x', S), false)
})

test('quantities, big differences and numbers', () => {
  assert.equal(parseQty('12,5'), 12.5)
  assert.equal(parseQty('1 270.5'), 1270.5)
  for (const bad of ['', '0', '-3', 'abc', '1e5', 'Infinity', null, '999999']) assert.equal(parseQty(bad), null)
  assert.equal(isBigDiff(10, 70, S), true)
  assert.equal(isBigDiff(-5, 1000, S), true)
  assert.equal(isBigDiff(1, 10, S), true) // 10% of a small issue
  assert.equal(isBigDiff(2, 100, S), false)
  assert.equal(transferNumber(2026, 123), 'TR-2026-000123')
  assert.equal(caseNumber('2026', 1), 'FR-2026-000001')
})

test('PIN is stored as a salted hash', async () => {
  const a = await hashPin('4821')
  assert.notEqual(a, await hashPin('4821'))
  assert.ok(!a.includes('4821:') && a.length > 60)
  assert.equal(await pinMatches('4821', a), true)
  assert.equal(await pinMatches('4822', a), false)
  assert.equal(await pinMatches('4821', null), false)
  for (const bad of ['123', '1234567', '12a4', 1234]) assert.equal(isPin(bad), false)
})
