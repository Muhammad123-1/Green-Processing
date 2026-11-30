/**
 * ERP Inventory — Phase 3: Product Identity Resolution Engine
 * 
 * Maps heterogeneous raw material names, 1C receipt titles, expense JSON keys,
 * and competing DB Product IDs into verified canonical identities without destructive merging.
 */

import { ProductMappingDefinition, MappingStatus } from './types'

export const CANONICAL_PRODUCT_REGISTRY: Record<string, ProductMappingDefinition> = {
  aysberg: {
    canonicalId: 'aysberg',
    name: 'Салат Айсберг',
    standardUz: 'Aysberg salati (xomashyo)',
    standardRu: 'Салат Айсберг (сырье)',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 230,
    associatedDbProductIds: [227, 230, 299],
    mappingStatus: 'AMBIGUOUS',
    evidence: 'DBda 3 ta alohida mahsulot mavjud: ID:227 (Салат Айсберг), ID:230 (Салат Айсберг xomashyo), ID:299 (Aysberg). Finished Good ID:216 xomashyodan qat\'iy ajratilgan.',
    notes: 'Aysberg barglari (bargin) va tayyor to\'g\'ralgan mahsulot xomashyo bilan birlashtirilmaydi.'
  },
  tomato: {
    canonicalId: 'tomato',
    name: 'Томат',
    standardUz: 'Pomidor / Tomat (xomashyo)',
    standardRu: 'Томаты свежие (сырье)',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 229,
    associatedDbProductIds: [226, 229],
    mappingStatus: 'AMBIGUOUS',
    evidence: 'DBda 2 ta xomashyo IDsi mavjud: ID:226 (Томат), ID:229 (Томаты свежие). Finished Good ID:217 alohida.',
    notes: 'Qadoqlangan pomidor tayyor mahsulot hisoblanadi va xomashyo kirimiga qo\'shilmaydi.'
  },
  cabbage: {
    canonicalId: 'cabbage',
    name: 'Капуста белокачанная',
    standardUz: 'Oq boshli karam',
    standardRu: 'Капуста белокочанная',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 233,
    associatedDbProductIds: [233],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:233 ga biriktirilgan. 12 kunlik 678.7 kg tafovut mavjud.',
    notes: 'ColeSlaw mahsulotiga sarflanadi.'
  },
  onion: {
    canonicalId: 'onion',
    name: 'лук салатный белый',
    standardUz: 'Oq salat piyozi',
    standardRu: 'Лук салатный белый',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 234,
    associatedDbProductIds: [234],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:234 ga biriktirilgan.'
  },
  carrot: {
    canonicalId: 'carrot',
    name: 'Морковь',
    standardUz: 'Qizil sabzi',
    standardRu: 'Морковь свежая',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 235,
    associatedDbProductIds: [235],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:235 ga biriktirilgan.'
  },
  cucumber: {
    canonicalId: 'cucumber',
    name: 'Огурцы свежие',
    standardUz: 'Yangi bodring',
    standardRu: 'Огурцы свежие',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 288,
    associatedDbProductIds: [288],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:288 ga biriktirilgan.'
  },
  lemon: {
    canonicalId: 'lemon',
    name: 'Лимон',
    standardUz: 'Limon',
    standardRu: 'Лимоны',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 285,
    associatedDbProductIds: [285],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:285 ga biriktirilgan.'
  },
  celery: {
    canonicalId: 'celery',
    name: 'Сельдерей',
    standardUz: 'Selderay',
    standardRu: 'Сельдерей',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 291,
    associatedDbProductIds: [291],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:291 ga biriktirilgan.'
  },
  rukkola: {
    canonicalId: 'rukkola',
    name: 'Руккола',
    standardUz: 'Rukkola',
    standardRu: 'Руккола',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 292,
    associatedDbProductIds: [292],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:292 ga biriktirilgan.'
  },
  lolloRosso: {
    canonicalId: 'lolloRosso',
    name: 'Lollo Rosso',
    standardUz: 'Lollo Rosso salati',
    standardRu: 'Салат Лолло Россо',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 293,
    associatedDbProductIds: [293],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:293 ga biriktirilgan.'
  },
  spinach: {
    canonicalId: 'spinach',
    name: 'Шпинат',
    standardUz: 'Shpinat',
    standardRu: 'Шпинат',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 294,
    associatedDbProductIds: [294],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:294 ga biriktirilgan.'
  },
  mint: {
    canonicalId: 'mint',
    name: 'Мята',
    standardUz: 'Yalpiz (Myata)',
    standardRu: 'Мята свежая',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 295,
    associatedDbProductIds: [295],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:295 ga biriktirilgan.'
  },
  saladMix: {
    canonicalId: 'saladMix',
    name: 'Микс салат',
    standardUz: 'Salat miks',
    standardRu: 'Микс салат',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    primaryDbProductId: 296,
    associatedDbProductIds: [296],
    mappingStatus: 'VERIFIED',
    evidence: 'Tayyor qorishma uchun xomashyo.'
  },
  box_corrugated: {
    canonicalId: 'box_corrugated',
    name: 'Коробка гофрированная',
    standardUz: 'Gofrokarton quti',
    standardRu: 'Коробка гофрокартон',
    category: 'Qadoqlash & Idishlar',
    unit: 'dona',
    isRawMaterial: false,
    primaryDbProductId: null,
    associatedDbProductIds: [],
    mappingStatus: 'MISSING',
    evidence: '14,000 quti zaxirasi tarixiy fallback sifatida mavjud bo\'lgan, lekin DBda rasmiy partiya bog\'lanishi yo\'q.'
  },
  hypochlorite_chlorine: {
    canonicalId: 'hypochlorite_chlorine',
    name: 'Гипохлорит натрия / Хлор',
    standardUz: 'Natriy gipoxlorit / Xlor',
    standardRu: 'Гипохлорит натрия / Хлор',
    category: 'Kimyoviy & Dezinfeksiya',
    unit: 'kg',
    isRawMaterial: false,
    primaryDbProductId: null,
    associatedDbProductIds: [],
    mappingStatus: 'MISSING',
    evidence: 'Dezinfeksiya vositasi. Tarixiy 900 kg fallback ishlatilgan, qat\'iy xarid hujjati talab etiladi.'
  }
}

/**
 * Resolves a raw string into a verified canonical product definition
 */
export function resolveCanonicalProduct(rawName: string | null | undefined): ProductMappingDefinition | null {
  if (!rawName) return null
  const s = rawName.trim().toLowerCase().replace(/\s+/g, ' ')

  // Iceberg leaf / barg vs Raw Iceberg
  if (s.includes('айсберг') || s.includes('iceberg')) {
    if (s.includes('лист') || s.includes('barg')) {
      // Distinct stream for outer leaf/trimmed leaf
      return {
        ...CANONICAL_PRODUCT_REGISTRY.aysberg,
        canonicalId: 'aysberg_leaf',
        standardUz: 'Aysberg bargi (ajratilgan)',
        standardRu: 'Лист айсберга (отделенный)',
        mappingStatus: 'AMBIGUOUS',
        evidence: 'Aysbergning tashqi yashil bargi, oddiy butun aysbergdan alohida hisoblanadi.'
      }
    }
    return CANONICAL_PRODUCT_REGISTRY.aysberg
  }

  // Tomato
  if (s.includes('томат') || s.includes('помидор') || s.includes('tomato')) {
    return CANONICAL_PRODUCT_REGISTRY.tomato
  }

  // Cabbage
  if (s.includes('капуста') || s.includes('слоу') || s.includes('slaw') || s.includes('karam')) {
    return CANONICAL_PRODUCT_REGISTRY.cabbage
  }

  // Onion
  if (s.includes('лук') || s.includes('onion') || s.includes('piyoz')) {
    return CANONICAL_PRODUCT_REGISTRY.onion
  }

  // Carrot
  if (s.includes('морков') || s.includes('carrot') || s.includes('sabzi')) {
    return CANONICAL_PRODUCT_REGISTRY.carrot
  }

  // Cucumber
  if (s.includes('огур') || s.includes('cucumber') || s.includes('bodring')) {
    return CANONICAL_PRODUCT_REGISTRY.cucumber
  }

  // Lemon
  if (s.includes('лимон') || s.includes('lemon')) {
    return CANONICAL_PRODUCT_REGISTRY.lemon
  }

  // Celery
  if (s.includes('сельдерей') || s.includes('celery') || s.includes('selder')) {
    return CANONICAL_PRODUCT_REGISTRY.celery
  }

  // Rukkola
  if (s.includes('руккол') || s.includes('руккал') || s.includes('rukkola')) {
    return CANONICAL_PRODUCT_REGISTRY.rukkola
  }

  // Lollo Rosso
  if (s.includes('лолло') || s.includes('rosso')) {
    return CANONICAL_PRODUCT_REGISTRY.lolloRosso
  }

  // Spinach
  if (s.includes('шпинат') || s.includes('spinach')) {
    return CANONICAL_PRODUCT_REGISTRY.spinach
  }

  // Mint
  if (s.includes('мята') || s.includes('mint') || s.includes('yalpiz')) {
    return CANONICAL_PRODUCT_REGISTRY.mint
  }

  // Salad Mix
  if (s.includes('микс') || s.includes('mix')) {
    return CANONICAL_PRODUCT_REGISTRY.saladMix
  }

  // Packaging (boxes)
  if (s.includes('короб') || s.includes('кароб') || s.includes('karobka')) {
    return CANONICAL_PRODUCT_REGISTRY.box_corrugated
  }

  // Chemicals (chlorine / hypochlorite)
  if (s.includes('хлор') || s.includes('гипохлорит')) {
    return CANONICAL_PRODUCT_REGISTRY.hypochlorite_chlorine
  }

  return null
}
