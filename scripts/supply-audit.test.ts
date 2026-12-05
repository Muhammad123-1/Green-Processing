import test from 'node:test'
import assert from 'node:assert/strict'
import { matchPaymentSupplier, splitOutstandingDebt } from '../src/lib/supplierDebts'
import { supplierLookupKey } from '../src/lib/inventoryEvidence'
import { parseTransactionInput } from '../src/lib/financeTransactionInput'
import { checkReceivedQuantities, isOrderStatus, optionalQuantity, parseExpectedDate, supplierCanSetStatus } from '../src/lib/orderInput'
import { canManageFinance, canViewSupplierDebts } from '../src/lib/supplyAuth'

// ---------------- supplier debts

test('debt: unpriced deliveries are not counted as money (no invented prices)', () => {
  const r = splitOutstandingDebt(
    [
      { date: '2026-11-01', amount: 1_000_000 },
      { date: '2026-11-02', amount: null },
    ],
    0,
    '2026-12-05'
  )
  assert.equal(r.purchased, 1_000_000)
  assert.equal(r.remaining, 1_000_000)
})

test('debt: payments settle the oldest deliveries first; only unpaid old ones are overdue', () => {
  const deliveries = [
    { date: '2026-11-01', amount: 600 }, // due 11-15
    { date: '2026-11-10', amount: 400 }, // due 11-24
    { date: '2026-12-01', amount: 500 }, // due 12-15 (not yet)
  ]
  const r = splitOutstandingDebt(deliveries, 700, '2026-12-05')
  assert.equal(r.purchased, 1500)
  assert.equal(r.remaining, 800)
  assert.equal(r.overdue, 300) // 1000 due by now - 700 paid
  assert.equal(r.notYetDue, 500)
  assert.equal(r.overdue + r.notYetDue, r.remaining)
})

test('debt: overpayment is an advance, not a negative debt', () => {
  const r = splitOutstandingDebt([{ date: '2026-11-01', amount: 100 }], 250, '2026-12-05')
  assert.equal(r.remaining, 0)
  assert.equal(r.overdue, 0)
  assert.equal(r.advance, 150)
})

test('debt: payment belongs to one supplier only — the longest matching name', () => {
  const keys = ['ekogrof', 'ekogrofplus', 'agro'].map(supplierLookupKey)
  assert.equal(matchPaymentSupplier("EKOGROF PLUS MChJ xomashyo qarzini to'lash", keys), 'ekogrofplus')
  assert.equal(matchPaymentSupplier("Ekogrof xomashyo qarzini to'lash", keys), 'ekogrof')
  assert.equal(matchPaymentSupplier('Elektr energiya uchun', keys), null)
  assert.equal(matchPaymentSupplier(null, keys), null)
})

test('debt: legal-form spelling does not split one supplier into two', () => {
  assert.equal(supplierLookupKey('ECO-GROW MChJ'), supplierLookupKey('eco grow'))
  assert.equal(supplierLookupKey('"Eco-Grow" ООО'), supplierLookupKey('ECO GROW'))
})

// ---------------- payments

test('payment: amount must be a positive number, type INCOME/EXPENSE, account set', () => {
  assert.equal(parseTransactionInput({ bankAccountId: 1, type: 'EXPENSE', amount: '-5' }).ok, false)
  assert.equal(parseTransactionInput({ bankAccountId: 1, type: 'EXPENSE', amount: '0' }).ok, false)
  assert.equal(parseTransactionInput({ bankAccountId: 1, type: 'EXPENSE', amount: '12abc' }).ok, false)
  assert.equal(parseTransactionInput({ bankAccountId: 1, type: 'TRANSFER_ALL', amount: '5' }).ok, false)
  assert.equal(parseTransactionInput({ type: 'EXPENSE', amount: '5' }).ok, false)
  const ok = parseTransactionInput({ bankAccountId: '2', type: 'expense', amount: '1 500 000', description: '  ECO xomashyo  ' })
  assert.ok(ok.ok)
  if (ok.ok) {
    assert.equal(ok.value.amount, 1_500_000)
    assert.equal(ok.value.type, 'EXPENSE')
    assert.equal(ok.value.description, 'ECO xomashyo')
    assert.equal(ok.value.category, 'GENERAL')
  }
})

// ---------------- orders

test('order: statuses are a closed list', () => {
  assert.ok(isOrderStatus('PENDING'))
  assert.ok(isOrderStatus('CANCELLED'))
  assert.equal(isOrderStatus('HACKED'), false)
  assert.equal(isOrderStatus(undefined), false)
})

test('order: a supplier can only report on-the-way / delivered for an open order', () => {
  assert.ok(supplierCanSetStatus('PENDING', 'IN_TRANSIT'))
  assert.ok(supplierCanSetStatus('IN_TRANSIT', 'DELIVERED'))
  assert.equal(supplierCanSetStatus('PENDING', 'CANCELLED'), false)
  assert.equal(supplierCanSetStatus('PENDING', 'ACCEPTED'), false)
  assert.equal(supplierCanSetStatus('CANCELLED', 'DELIVERED'), false)
  assert.equal(supplierCanSetStatus('DELIVERED', 'IN_TRANSIT'), false)
})

test('order: quantities cannot be negative; received parts cannot exceed delivered', () => {
  assert.equal(optionalQuantity('-3', 'Miqdor').ok, false)
  assert.equal(optionalQuantity('abc', 'Miqdor').ok, false)
  assert.deepEqual(optionalQuantity(undefined, 'Miqdor'), { ok: true, value: undefined })
  assert.deepEqual(optionalQuantity('', 'Miqdor'), { ok: true, value: null })
  assert.deepEqual(optionalQuantity('12,5', 'Miqdor'), { ok: true, value: 12.5 })
  assert.equal(checkReceivedQuantities({ delivered: 100, accepted: 90, rejected: 10 }), null)
  assert.ok(checkReceivedQuantities({ delivered: 100, accepted: 120, rejected: 0 }))
  assert.ok(checkReceivedQuantities({ delivered: 100, accepted: 95, rejected: 10 }))
  assert.equal(checkReceivedQuantities({ delivered: null, accepted: 95, rejected: 10 }), null)
})

test('order: an expected date that is not a date is rejected, not replaced', () => {
  assert.equal(parseExpectedDate('not-a-date').ok, false)
  assert.equal(parseExpectedDate('1970-01-01').ok, false)
  assert.equal(parseExpectedDate('').ok, false)
  assert.ok(parseExpectedDate('2026-12-06').ok)
})

// ---------------- permissions

test('permissions: supplier debts and money movements are not for suppliers or shop-floor roles', () => {
  for (const r of ['ADMIN', 'DIRECTOR', 'SUPPLY', 'ACCOUNTING']) assert.ok(canViewSupplierDebts(r), r)
  for (const r of ['SUPPLIER', 'WAREHOUSE', 'KITCHEN', '', null]) assert.equal(canViewSupplierDebts(r), false, String(r))
  for (const r of ['ADMIN', 'DIRECTOR', 'ACCOUNTING']) assert.ok(canManageFinance(r), r)
  for (const r of ['SUPPLY', 'SUPPLIER', 'WAREHOUSE']) assert.equal(canManageFinance(r), false, r)
})
