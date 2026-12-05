import test from 'node:test'
import assert from 'node:assert/strict'

import { normalizeProductNameKey } from '../src/lib/fifoSync'

test('nomenclature key ignores case, surrounding/inner whitespace and ё/е', () => {
  assert.equal(normalizeProductNameKey('  Стул   пластмас '), 'стул пластмас')
  assert.equal(normalizeProductNameKey('ЛИМОННАЯ КИСЛОТА'), normalizeProductNameKey('лимонная кислота'))
  assert.equal(normalizeProductNameKey('Свёкла'), normalizeProductNameKey('Свекла'))
  assert.equal(normalizeProductNameKey('Suma Bac'), 'suma bac')
})

test('different products keep different keys (no accidental merge)', () => {
  assert.notEqual(
    normalizeProductNameKey('Перчатка (М) синий SAFE TOUCH нитриловые'),
    normalizeProductNameKey('Перчатка (Л) синий SAFE TOUCH нитриловые'),
  )
  assert.notEqual(normalizeProductNameKey('Яшик 600х400х250см25'), normalizeProductNameKey('Яшик КР 600х400х200см20'))
})

test('null/empty input does not throw', () => {
  assert.equal(normalizeProductNameKey(undefined as unknown as string), '')
  assert.equal(normalizeProductNameKey(''), '')
})
