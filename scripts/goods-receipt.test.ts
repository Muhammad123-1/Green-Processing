import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canReceiveGoods,
  canResolveReceipts,
  canSeeReceiptAmounts,
  canViewReceipts,
  defaultAcceptedQty,
  detectDiscrepancies,
  nakladnoyNumber,
  orderStatusAfterReceipt,
  receiptAmount,
} from '../src/lib/goodsReceipt'
import { matchReceiptCost } from '../src/lib/inventoryEvidence'

test('receipt roles: warehouse receives, supply/director resolve, accounting sees amounts, warehouse does not', () => {
  assert.equal(canReceiveGoods('WAREHOUSE'), true)
  assert.equal(canReceiveGoods('SUPPLY'), false)
  assert.equal(canResolveReceipts('SUPPLY'), true)
  assert.equal(canResolveReceipts('DIRECTOR'), true)
  assert.equal(canResolveReceipts('WAREHOUSE'), false)
  assert.equal(canViewReceipts('ACCOUNTING'), true)
  assert.equal(canViewReceipts('PRODUCTION'), false)
  assert.equal(canSeeReceiptAmounts('ACCOUNTING'), true)
  assert.equal(canSeeReceiptAmounts('WAREHOUSE'), false)
})

test('no discrepancy when quantities agree within 1% and a price is set', () => {
  assert.deepEqual(detectDiscrepancies({ orderedQty: 1000, invoiceQty: 1000, actualQty: 995, rejectedQty: 0, unitPrice: 5000 }), [])
})

test('differences: quantity vs order, vs supplier invoice, rejected goods, missing price', () => {
  const codes = detectDiscrepancies({ orderedQty: 1000, invoiceQty: 980, actualQty: 950, rejectedQty: 12, unitPrice: null }).map((d) => d.code)
  assert.deepEqual(codes, ['QTY_VS_ORDER', 'QTY_VS_INVOICE', 'REJECTED', 'NO_PRICE'])
})

test('accepted quantity, amount, numbering and order status', () => {
  assert.equal(defaultAcceptedQty(950, 12), 938)
  assert.equal(receiptAmount(938, 5000), 4_690_000)
  assert.equal(receiptAmount(938, null), null)
  assert.equal(nakladnoyNumber('2026', 7), 'NAK-2026-000007')
  assert.equal(orderStatusAfterReceipt(1000, 995), 'ACCEPTED')
  assert.equal(orderStatusAfterReceipt(1000, 900), 'PARTIAL')
})

test('an arrival from a confirmed nakladnoy is priced by the nakladnoy (stock value and supplier debt)', () => {
  const m = matchReceiptCost({ id: 1, date: '2026-12-06', nomenclature: 'Томат', quantity: 938, supplier: 'X', goodsReceiptId: 5, unitPrice: 5000, ttnNumber: 'NAK-2026-000001' }, [], (n) => n)
  assert.equal(m.status, 'VERIFIED')
  assert.equal(m.price, 5000)
  assert.equal(m.actNumber, 'NAK-2026-000001')
  // without a nakladnoy the old rule applies (no act -> no price)
  assert.equal(matchReceiptCost({ id: 2, date: '2026-12-06', nomenclature: 'Томат', quantity: 10, supplier: 'X' }, [], (n) => n).price, null)
})
