import { resolveProductMeta } from './productTaxonomy'

export type ProdCategoryId = 'all' | 'tomato' | 'iceberg' | 'coleslaw' | 'onion' | 'other'

export function classifyProdCategory(allNames: string): Exclude<ProdCategoryId, 'all'> {
  const p = (allNames || '').toLowerCase()
  if (p.includes('томат') || p.includes('помидор') || p.includes('tomat') || p.includes('pomidor')) {
    return 'tomato'
  }
  if (p.includes('айсберг') || p.includes('айзберг') || p.includes('aysberg') || p.includes('iceberg')) {
    return 'iceberg'
  }
  if (
    p.includes('коул') ||
    p.includes('капуст') ||
    p.includes('coleslaw') ||
    p.includes('karam') ||
    p.includes('koul') ||
    p.includes('slou') ||
    p.includes('морков') ||
    p.includes('sabzi') ||
    p.includes('carrot')
  ) {
    return 'coleslaw'
  }
  if (p.includes('лук') || p.includes('пиёз') || p.includes('onion') || p.includes('piyoz')) {
    return 'onion'
  }
  return 'other'
}

export function classifyFinishedOutputCategory(allNames: string): Exclude<ProdCategoryId, 'all'> {
  const p = (allNames || '').toLowerCase()
  if (p.includes('томат') || p.includes('помидор') || p.includes('tomat') || p.includes('pomidor')) return 'tomato'
  if (p.includes('айсберг') || p.includes('айзберг') || p.includes('aysberg') || p.includes('iceberg')) return 'iceberg'
  if (p.includes('коул') || p.includes('капуст') || p.includes('coleslaw') || p.includes('karam') || p.includes('koul') || p.includes('slou')) return 'coleslaw'
  if (p.includes('лук') || p.includes('пиёз') || p.includes('onion') || p.includes('piyoz')) return 'onion'
  return 'other'
}

function getAllNameVariants(item: any): string[] {
  if (!item) return []
  if (typeof item === 'string') return [item]
  return [item.name, item.nameUz, item.nameRu, item.nameEn].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  )
}

function canonicalForSku(rawName: string): string {
  const p = rawName.toLowerCase()
  if (p.includes('томат') || p.includes('помидор') || p.includes('tomat') || p.includes('pomidor')) return 'prod_tomato'
  if (p.includes('айсберг') || p.includes('айзберг') || p.includes('aysberg') || p.includes('iceberg')) return 'prod_iceberg'
  if (p.includes('лук') || p.includes('пиёз') || p.includes('onion') || p.includes('piyoz')) return 'prod_onion_white'
  if (p.includes('мята') || p.includes('ялпиз') || p.includes('yalpiz') || p.includes('myata') || p.includes('mint')) return 'prod_mint'
  if (p.includes('руккол') || p.includes('рукол') || p.includes('rukkol') || p.includes('arugula')) return 'prod_rukkola'
  if (p.includes('шпинат') || p.includes('shpinat') || p.includes('spinach')) return 'prod_spinach'
  if (p.includes('сельдер') || p.includes('selder') || p.includes('celery')) return 'prod_celery'
  if (p.includes('лимон') || p.includes('limon') || p.includes('lemon')) return 'prod_lemon'
  if (p.includes('огур') || p.includes('bodring') || p.includes('cucumber')) return 'prod_cucumber'
  if (p.includes('лолло') || p.includes('lollo')) return 'prod_lollo_rosso'
  return resolveProductMeta(rawName).canonicalId
}

/**
 * Checks whether a finished output item belongs to the currently selected product/category filter.
 */
export function doesOutputMatchSelection(outputItem: any, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'all') return true
  const names = getAllNameVariants(outputItem)
  if (names.length === 0) return false
  const joined = names.join(' ')

  if (selectedCategory === 'tomato' || selectedCategory === 'iceberg' || selectedCategory === 'coleslaw' || selectedCategory === 'onion' || selectedCategory === 'other') {
    return classifyFinishedOutputCategory(joined) === selectedCategory
  }

  const selLower = selectedCategory.toLowerCase().trim()
  if (names.some((n) => n.toLowerCase().trim() === selLower)) {
    return true
  }
  const selCanon = resolveProductMeta(selectedCategory).canonicalId
  if (selCanon && selCanon !== 'unknown' && !selCanon.startsWith('custom_')) {
    return names.some((n) => resolveProductMeta(n).canonicalId === selCanon)
  }
  return names.some((n) => n.toLowerCase().includes(selLower) || selLower.includes(n.toLowerCase()))
}

/**
 * Checks whether a raw material item belongs to the currently selected finished product/category filter.
 */
export function doesRawMaterialMatchSelection(rawItem: any, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'all') return true
  const names = getAllNameVariants(rawItem)
  if (names.length === 0) return false
  const joined = names.join(' ').toLowerCase()

  if (selectedCategory === 'tomato' || selectedCategory === 'iceberg' || selectedCategory === 'coleslaw' || selectedCategory === 'onion' || selectedCategory === 'other') {
    return classifyProdCategory(joined) === selectedCategory
  }

  const selLower = selectedCategory.toLowerCase().trim()

  // Special multi-ingredient finished products
  if (selLower.includes('коул') || selLower.includes('koul') || selLower.includes('slou') || selLower.includes('coleslaw')) {
    return classifyProdCategory(joined) === 'coleslaw'
  }
  if (selLower.includes('микс') || selLower.includes('miks') || selLower.includes('mix')) {
    return (
      joined.includes('шпинат') ||
      joined.includes('shpinat') ||
      joined.includes('руккол') ||
      joined.includes('rukkol') ||
      joined.includes('лолло') ||
      joined.includes('lollo')
    )
  }

  // Exact or mapped canonical match (e.g. "Butun pomidor" -> prod_tomato)
  const targetCanon = canonicalForSku(selectedCategory)
  const rawCanons = [rawItem?.canonicalId, ...names.map((n) => canonicalForSku(n))].filter(Boolean)
  if (targetCanon && targetCanon !== 'unknown' && !targetCanon.startsWith('custom_')) {
    return rawCanons.includes(targetCanon)
  }

  return names.some((n) => n.toLowerCase().includes(selLower) || selLower.includes(n.toLowerCase()))
}
