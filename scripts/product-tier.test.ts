import test from 'node:test'
import assert from 'node:assert/strict'
import { MAIN_PRODUCT_IDS, STOCK_TRACKED_PRODUCT_IDS, getProductTier } from '../src/lib/productTier'

test('exactly the 13 main products are MAIN', () => {
  assert.equal(MAIN_PRODUCT_IDS.length, 13)
  assert.equal(new Set(MAIN_PRODUCT_IDS).size, 13)
  // 12 vegetables + box (246); chlorine (231) is secondary
  assert.equal(getProductTier(231), 'SECONDARY')
  // …but its warehouse stock is still kept by the inventory sync
  assert.ok(STOCK_TRACKED_PRODUCT_IDS.includes(231))
  for (const id of MAIN_PRODUCT_IDS) assert.ok(STOCK_TRACKED_PRODUCT_IDS.includes(id))
  for (const id of [230, 229, 234, 288, 285, 291, 292, 293, 294, 295, 233, 235, 246]) {
    assert.equal(getProductTier(id), 'MAIN', `id ${id}`)
  }
})

test('every other product is SECONDARY', () => {
  // e.g. iodised salt, red cabbage, gloves, duplicate cucumber 284
  for (const id of [364, 365, 238, 284, 568, 1, 999999]) {
    assert.equal(getProductTier(id), 'SECONDARY', `id ${id}`)
  }
})
