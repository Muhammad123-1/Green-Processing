import { resolveProductMeta } from './productTaxonomy'
import { translateProductName as mapLegacyProductName } from './directorLocalization'
import { getProductName as mapLegacyCatalogName } from './productTranslation'

export type SupportedLang = 'uz' | 'ru' | 'en'

export interface ProductTranslationRecord {
  productId: number
  nameUz: string
  nameRu: string
  nameEn: string
  updatedAt?: string
  updatedBy?: string
}

export type ProductTranslationCatalogMap = Record<number, ProductTranslationRecord>

const EXTRA_HERBS_AND_VEG: Record<string, { uz: string; ru: string; en: string }> = {
  'руккола': { uz: 'Rukkola', ru: 'Руккола', en: 'Arugula (Rukkola)' },
  'рукола': { uz: 'Rukkola', ru: 'Руккола', en: 'Arugula (Rukkola)' },
  'rukkola': { uz: 'Rukkola', ru: 'Руккола', en: 'Arugula (Rukkola)' },
  'arugula': { uz: 'Rukkola', ru: 'Руккола', en: 'Arugula (Rukkola)' },
  'шпинат': { uz: 'Shpinat', ru: 'Шпинат', en: 'Spinach' },
  'shpinat': { uz: 'Shpinat', ru: 'Шпинат', en: 'Spinach' },
  'spinach': { uz: 'Shpinat', ru: 'Шпинат', en: 'Spinach' },
  'мята': { uz: 'Yalpiz', ru: 'Мята', en: 'Mint' },
  'yalpiz': { uz: 'Yalpiz', ru: 'Мята', en: 'Mint' },
  'mint': { uz: 'Yalpiz', ru: 'Мята', en: 'Mint' },
  'сельдерей': { uz: 'Selderey', ru: 'Сельдерей', en: 'Celery' },
  'сельдери': { uz: 'Selderey', ru: 'Сельдерей', en: 'Celery' },
  'selderey': { uz: 'Selderey', ru: 'Сельдерей', en: 'Celery' },
  'selderiy': { uz: 'Selderey', ru: 'Сельдерей', en: 'Celery' },
  'celery': { uz: 'Selderey', ru: 'Сельдерей', en: 'Celery' },
  'лолло россо': { uz: 'Lollo Rosso salati', ru: 'Салат Лолло Россо', en: 'Lollo Rosso Lettuce' },
  'салат лолло россо': { uz: 'Lollo Rosso salati', ru: 'Салат Лолло Россо', en: 'Lollo Rosso Lettuce' },
  'lollo rosso': { uz: 'Lollo Rosso salati', ru: 'Салат Лолло Россо', en: 'Lollo Rosso Lettuce' },
  'романо': { uz: 'Romano salati', ru: 'Салат Романо', en: 'Romaine Lettuce' },
  'салат романо': { uz: 'Romano salati', ru: 'Салат Романо', en: 'Romaine Lettuce' },
  'редис свежий': { uz: 'Yangi rediska', ru: 'Редис свежий', en: 'Fresh Radish' },
  'тыква свежая': { uz: 'Yangi qovoq', ru: 'Тыква свежая', en: 'Fresh Pumpkin' },
  'кабачки свежие': { uz: 'Yangi qovoqcha (Kabachki)', ru: 'Кабачки свежие', en: 'Fresh Zucchini' },
  'базилик свежий': { uz: 'Rayhon (Bazilik)', ru: 'Базилик свежий', en: 'Fresh Basil' },
  'розмарин свежий': { uz: 'Rozmarin', ru: 'Розмарин свежий', en: 'Fresh Rosemary' },
  'тимьян свежий': { uz: 'Timyan (Jambil)', ru: 'Тимьян свежий', en: 'Fresh Thyme' },
  'тархун свежий': { uz: 'Tarxun', ru: 'Тархун свежий', en: 'Fresh Tarragon' },
  'орегано свежий': { uz: 'Oregano', ru: 'Орегано свежий', en: 'Fresh Oregano' },
}

export function resolveAllProductNames(params: {
  productId?: number | null
  rawName?: string | null
  nameUz?: string | null
  nameRu?: string | null
  nameEn?: string | null
  catalogMap?: ProductTranslationCatalogMap
}): { uz: string; ru: string; en: string; hasExplicitCatalog: boolean; hasTaxonomyMatch: boolean } {
  const raw = String(params.rawName || '').trim()
  const lower = raw.toLowerCase()
  const catalogEntry = params.productId != null && params.catalogMap ? params.catalogMap[params.productId] : undefined

  const meta = raw ? resolveProductMeta(raw) : null
  const hasTaxonomy = Boolean(meta && meta.canonicalId !== 'unknown' && !meta.canonicalId.startsWith('custom_'))
  const extra = EXTRA_HERBS_AND_VEG[lower]

  const fallbackUz = extra?.uz || (hasTaxonomy ? meta!.uz : '') || mapLegacyProductName(raw, 'uz') || mapLegacyCatalogName(raw, 'uz') || raw
  const fallbackRu = extra?.ru || (hasTaxonomy ? meta!.ru : '') || mapLegacyProductName(raw, 'ru') || raw
  const fallbackEn = extra?.en || (hasTaxonomy ? meta!.en : '') || mapLegacyProductName(raw, 'en') || mapLegacyCatalogName(raw, 'en') || raw

  return {
    uz: (catalogEntry?.nameUz || params.nameUz || '').trim() || fallbackUz || raw,
    ru: (catalogEntry?.nameRu || params.nameRu || '').trim() || fallbackRu || raw,
    en: (catalogEntry?.nameEn || params.nameEn || '').trim() || fallbackEn || raw,
    hasExplicitCatalog: Boolean(catalogEntry?.nameUz && catalogEntry?.nameRu && catalogEntry?.nameEn),
    hasTaxonomyMatch: hasTaxonomy || Boolean(extra),
  }
}

export function resolveLocalizedProductName(params: {
  productId?: number | null
  rawName?: string | null
  nameUz?: string | null
  nameRu?: string | null
  nameEn?: string | null
  lang?: string
  catalogMap?: ProductTranslationCatalogMap
}): string {
  const lang = params.lang === 'ru' ? 'ru' : params.lang === 'en' ? 'en' : 'uz'
  const resolved = resolveAllProductNames(params)
  return resolved[lang] || String(params.rawName || '').trim()
}

export function matchesMultilingualSearch(
  item: {
    id?: number | null
    productId?: number | null
    name?: string | null
    productName?: string | null
    nameUz?: string | null
    nameRu?: string | null
    nameEn?: string | null
    code?: string | null
    canonicalId?: string | null
  },
  query: string,
  catalogMap?: ProductTranslationCatalogMap
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true

  const rawName = item.name || item.productName || ''
  const resolved = resolveAllProductNames({
    productId: item.id ?? item.productId,
    rawName,
    nameUz: item.nameUz,
    nameRu: item.nameRu,
    nameEn: item.nameEn,
    catalogMap,
  })

  const queryMeta = resolveProductMeta(q)
  const itemMeta = rawName ? resolveProductMeta(rawName) : null

  if (
    queryMeta.canonicalId !== 'unknown' &&
    !queryMeta.canonicalId.startsWith('custom_') &&
    itemMeta &&
    queryMeta.canonicalId === itemMeta.canonicalId
  ) {
    return true
  }

  const haystacks = [
    rawName,
    item.code || '',
    item.canonicalId || '',
    resolved.uz,
    resolved.ru,
    resolved.en,
    item.nameUz || '',
    item.nameRu || '',
    item.nameEn || '',
  ]

  return haystacks.some((h) => h.toLowerCase().includes(q))
}

export interface TranslationValidationResult {
  valid: boolean
  error?: string
  normalized?: { nameUz: string; nameRu: string; nameEn: string }
}

export function normalizeTranslationInput(
  input: { nameUz?: unknown; nameRu?: unknown; nameEn?: unknown },
  existingProducts: Array<{ id: number; name: string; nameUz?: string | null; nameRu?: string | null; nameEn?: string | null; type?: string }> = [],
  options: { excludeProductId?: number; productType?: string } = {}
): TranslationValidationResult {
  const nameUz = String(input.nameUz ?? '').replace(/\s+/g, ' ').trim()
  const nameRu = String(input.nameRu ?? '').replace(/\s+/g, ' ').trim()
  const nameEn = String(input.nameEn ?? '').replace(/\s+/g, ' ').trim()

  if (!nameUz) return { valid: false, error: "O'zbekcha mahsulot nomi kiritilishi shart" }
  if (!nameRu) return { valid: false, error: 'Название товара на русском языке обязательно' }
  if (!nameEn) return { valid: false, error: 'Product name in English is required' }

  const targetType = options.productType || 'RAW_MATERIAL'
  const lowerUz = nameUz.toLowerCase()
  const lowerRu = nameRu.toLowerCase()
  const lowerEn = nameEn.toLowerCase()

  for (const p of existingProducts) {
    if (options.excludeProductId != null && p.id === options.excludeProductId) continue
    if (p.type && p.type !== targetType) continue // Raw material and finished goods remain distinct

    const pUz = (p.nameUz || '').trim().toLowerCase()
    const pRu = (p.nameRu || p.name || '').trim().toLowerCase()
    const pEn = (p.nameEn || '').trim().toLowerCase()

    if ((pUz && pUz === lowerUz) || (pRu && pRu === lowerRu) || (pEn && pEn === lowerEn)) {
      return {
        valid: false,
        error: `Ushbu tarjima nomi allaqachon mavjud (ID: ${p.id}, "${p.name}"). Takroriy mahsulot yaratib bo'lmaydi.`,
      }
    }
  }

  return { valid: true, normalized: { nameUz, nameRu, nameEn } }
}

export function auditProductTranslations(
  products: Array<{ id: number; name: string; type?: string | null; isActive?: boolean }>,
  catalogMap: ProductTranslationCatalogMap
) {
  return products.map((p) => {
    const entry = catalogMap[p.id]
    const resolved = resolveAllProductNames({
      productId: p.id,
      rawName: p.name,
      catalogMap,
    })
    const missingFields: Array<'nameUz' | 'nameRu' | 'nameEn'> = []
    if (!entry?.nameUz?.trim() && resolved.uz === p.name && !resolved.hasTaxonomyMatch) missingFields.push('nameUz')
    if (!entry?.nameRu?.trim() && !resolved.hasTaxonomyMatch && !/[а-яё]/i.test(p.name)) missingFields.push('nameRu')
    if (!entry?.nameEn?.trim() && resolved.en === p.name && !resolved.hasTaxonomyMatch) missingFields.push('nameEn')

    return {
      productId: p.id,
      name: p.name,
      type: p.type || 'RAW_MATERIAL',
      isActive: p.isActive ?? true,
      explicitSaved: Boolean(entry),
      resolvedNames: { uz: resolved.uz, ru: resolved.ru, en: resolved.en },
      missingFields,
      status: entry ? 'VERIFIED_EXPLICIT' : resolved.hasTaxonomyMatch ? 'AUTO_TAXONOMY_ONLY' : 'NEEDS_TRANSLATION',
    }
  })
}
