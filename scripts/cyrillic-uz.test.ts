import test from 'node:test'
import assert from 'node:assert/strict'
import { toUzLatin } from '../src/lib/cyrillicToUz'
import { resolveProductMeta } from '../src/lib/productTaxonomy'

test('Cyrillic names of people and companies become Uzbek Latin', () => {
  assert.equal(toUzLatin('Камбарова А.М.'), 'Kambarova A.M.')
  assert.equal(toUzLatin('Кибрай барака'), 'Kibray baraka')
  assert.equal(toUzLatin('ЗОКИР ЕНД ГРУП'), 'Zokir End Grup')
  assert.equal(toUzLatin('Green Agro 22'), 'Green Agro 22')
  assert.equal(toUzLatin(null), '')
})

test('white onion typed as "ЛУК БЕЛЫЙ" resolves to the onion product', () => {
  assert.equal(resolveProductMeta('ЛУК БЕЛЫЙ').canonicalId, 'prod_onion_white')
})
