import { prisma } from './prisma'
import { ProductTranslationCatalogMap, ProductTranslationRecord } from './productI18n'

export const PRODUCT_TRANSLATIONS_SETTING_KEY = 'PRODUCT_TRANSLATIONS_CATALOG'

export async function loadProductTranslationCatalog(): Promise<ProductTranslationCatalogMap> {
  try {
    const row = await prisma.setting.findUnique({
      where: { key: PRODUCT_TRANSLATIONS_SETTING_KEY },
      select: { value: true },
    })
    if (!row?.value) return {}
    const parsed = JSON.parse(row.value)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: ProductTranslationCatalogMap = {}
    for (const [k, v] of Object.entries(parsed)) {
      const id = Number(k)
      if (Number.isInteger(id) && v && typeof v === 'object') {
        const rec = v as Partial<ProductTranslationRecord>
        result[id] = {
          productId: id,
          nameUz: String(rec.nameUz || '').trim(),
          nameRu: String(rec.nameRu || '').trim(),
          nameEn: String(rec.nameEn || '').trim(),
          updatedAt: rec.updatedAt,
          updatedBy: rec.updatedBy,
        }
      }
    }
    return result
  } catch {
    return {}
  }
}

export async function saveProductTranslationEntry(entry: ProductTranslationRecord): Promise<ProductTranslationCatalogMap> {
  const catalog = await loadProductTranslationCatalog()
  catalog[entry.productId] = {
    ...entry,
    updatedAt: entry.updatedAt || new Date().toISOString(),
  }
  await prisma.setting.upsert({
    where: { key: PRODUCT_TRANSLATIONS_SETTING_KEY },
    create: {
      key: PRODUCT_TRANSLATIONS_SETTING_KEY,
      value: JSON.stringify(catalog),
      category: 'localization',
    },
    update: {
      value: JSON.stringify(catalog),
      category: 'localization',
    },
  })
  return catalog
}
