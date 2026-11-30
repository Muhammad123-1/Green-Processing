/**
 * ERP Inventory — Phase 4: Corrected Product Identity Resolution Engine
 * 
 * Maps heterogeneous raw material names, 1C receipt titles, expense JSON keys,
 * and competing DB Product IDs into verified canonical identities without destructive merging.
 * Strictly separates raw materials from finished goods, enforces product families vs inventory identities.
 */

import { ProductMappingDefinition, MappingStatus, ProductType } from './types'

export interface CatalogProductAuditItem {
  productId: number
  productCode: string | null
  productName: string
  nomenclature: string
  productType: ProductType
  category: string | null
  measurementUnit: string
  businessPurpose: string
  productFamily: string
  inventoryIdentity: string
  sourceDocuments: string[]
  mappingStatus: MappingStatus
  resolutionDecision: string
}

export const CATALOG_PRODUCT_AUDIT_MATRIX: CatalogProductAuditItem[] = [
  {
    productId: 216,
    productCode: null,
    productName: 'tomat',
    nomenclature: 'tomat (tayyor mahsulot)',
    productType: 'FINISHED_GOOD',
    category: null,
    measurementUnit: 'kg',
    businessPurpose: 'Oshxona / tayyor oshpazlik tomati mahsuloti. Nofaol (isActive: false).',
    productFamily: 'family_tomato',
    inventoryIdentity: 'fg_tomat',
    sourceDocuments: ['ShopExpense:outputs', 'ProductionOrder'],
    mappingStatus: 'EXCLUDED',
    resolutionDecision: 'Xomashyo ombori (raw material ledger) hisobidan qat\'iy chiqarilgan. Tayyor mahsulot sifatida alohida saqlanadi.'
  },
  {
    productId: 217,
    productName: 'aysberg',
    productCode: null,
    nomenclature: 'aysberg (tayyor salat)',
    productType: 'FINISHED_GOOD',
    category: null,
    measurementUnit: 'kg',
    businessPurpose: 'Tayyor qadoqlangan Aysberg salati mahsuloti. Nofaol (isActive: false).',
    productFamily: 'family_iceberg',
    inventoryIdentity: 'fg_aysberg',
    sourceDocuments: ['ShopExpense:outputs', 'ProductionOrder'],
    mappingStatus: 'EXCLUDED',
    resolutionDecision: 'Xomashyo omboridan qat\'iy chiqarilgan. Finished Good sifatida alohida saqlanadi.'
  },
  {
    productId: 226,
    productName: 'Tomat',
    productCode: '22.10/27',
    nomenclature: 'Tomat (test/legacy)',
    productType: 'RAW_MATERIAL',
    category: 'Tomat',
    measurementUnit: 'kg',
    businessPurpose: 'Tarixiy/sinov xomashyo kodi (2026-10-22 da kiritilgan, nofaol).',
    productFamily: 'family_tomato',
    inventoryIdentity: 'raw_tomato_legacy_226',
    sourceDocuments: ['IncomingRawMaterialAct (tarixiy aktlar)'],
    mappingStatus: 'CONFLICT',
    resolutionDecision: 'Avtomatik 229 ga merge qilinmaydi. Biznes xodimi tasdig\'i (REQUIRES_APPROVAL) talab etiladi.'
  },
  {
    productId: 229,
    productName: 'Томат',
    productCode: 'PRD-ТОМА-248',
    nomenclature: 'Томаты свежие (сырье)',
    productType: 'RAW_MATERIAL',
    category: 'Sabzavot (Pomidor)',
    measurementUnit: 'kg',
    businessPurpose: 'Asosiy faol qabul qilinuvchi yangi pomidor xomashyosi (GOST 34298-2017).',
    productFamily: 'family_tomato',
    inventoryIdentity: 'raw_tomato',
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense:balances'],
    mappingStatus: 'VERIFIED',
    resolutionDecision: 'Yagona tasdiqlangan asosiy pomidor xomashyosi katalog ID si.'
  },
  {
    productId: 227,
    productName: 'Ayzberg',
    productCode: '22.10/36',
    nomenclature: 'Ayzberg (test)',
    productType: 'RAW_MATERIAL',
    category: 'Ayzberg',
    measurementUnit: 'kg',
    businessPurpose: 'Tarixiy xomashyo partiya yozuvi (2026-10-22 da kiritilgan, nofaol).',
    productFamily: 'family_iceberg',
    inventoryIdentity: 'raw_iceberg_legacy_227',
    sourceDocuments: ['IncomingRawMaterialAct (tarixiy)'],
    mappingStatus: 'CONFLICT',
    resolutionDecision: 'Avtomatik birlashtirilmaydi. REQUIRES_APPROVAL statusida qoldiriladi.'
  },
  {
    productId: 228,
    productName: 'Ayzbetg',
    productCode: '22.10/37',
    nomenclature: 'Ayzbetg (xato matn)',
    productType: 'RAW_MATERIAL',
    category: 'Ayzberg',
    measurementUnit: 'kg',
    businessPurpose: 'Nomida xatolik bo\'lgan tarixiy xomashyo kodi (nofaol).',
    productFamily: 'family_iceberg',
    inventoryIdentity: 'raw_iceberg_legacy_228',
    sourceDocuments: ['IncomingRawMaterialAct (tarixiy)'],
    mappingStatus: 'CONFLICT',
    resolutionDecision: 'Avtomatik merge qilinmaydi. Faqat buxgalteriya tasdig\'i bilan yopiladi.'
  },
  {
    productId: 230,
    productName: 'Салат Айсберг',
    productCode: 'PRD-САЛА-480',
    nomenclature: 'Салат Айсберг (сырье)',
    productType: 'RAW_MATERIAL',
    category: 'Sabzavot (Aysberg)',
    measurementUnit: 'kg',
    businessPurpose: 'Asosiy faol qabul qilinuvchi Aysberg salat boshlari xomashyosi (GOST 32882-2014).',
    productFamily: 'family_iceberg',
    inventoryIdentity: 'raw_aysberg',
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense:balances'],
    mappingStatus: 'VERIFIED',
    resolutionDecision: 'Yagona tasdiqlangan asosiy Aysberg xomashyosi katalog ID si.'
  },
  {
    productId: 299,
    productName: 'Айсберг',
    productCode: 'PRD-АЙСБ-722',
    nomenclature: 'Айсберг (muqobil)',
    productType: 'RAW_MATERIAL',
    category: 'Sabzavot (Aysberg)',
    measurementUnit: 'kg',
    businessPurpose: 'Muqobil sinov xomashyo kodi (nofaol).',
    productFamily: 'family_iceberg',
    inventoryIdentity: 'raw_iceberg_alt_299',
    sourceDocuments: ['Product katalogi'],
    mappingStatus: 'REQUIRES_APPROVAL',
    resolutionDecision: 'Avtomatik 230 ga qo\'shilmaydi. Biznes tasdig\'i talab qilinadi.'
  },
  {
    productId: 233,
    productName: 'Капуста белокачанная',
    productCode: 'PRD-КАПУ-370',
    nomenclature: 'Капуста белокочанная свежая',
    productType: 'RAW_MATERIAL',
    category: 'Sabzavot (Karam)',
    measurementUnit: 'kg',
    businessPurpose: 'ColeSlaw va boshqa salatlar uchun yangi oq boshli karam xomashyosi (GOST 34306-2017).',
    productFamily: 'family_cabbage',
    inventoryIdentity: 'raw_cabbage',
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense:balances'],
    mappingStatus: 'VERIFIED',
    resolutionDecision: 'Katalogda yagona ID:233 ga biriktirilgan. 12 kunlik 678.7 kg tafovut mavjud.'
  }
]

export const CANONICAL_PRODUCT_REGISTRY: Record<string, ProductMappingDefinition> = {
  aysberg: {
    canonicalId: 'aysberg',
    inventoryIdentity: 'raw_aysberg',
    productFamily: 'family_iceberg',
    productType: 'RAW_MATERIAL',
    name: 'Салат Айсберг',
    standardUz: 'Aysberg salati (xomashyo)',
    standardRu: 'Салат Айсберг (сырье)',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi salat tayyorlash uchun asosiy kiruvchi boshli Aysberg xomashyosi',
    primaryDbProductId: 230,
    associatedDbProductIds: [230],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogdagi faol tasdiqlangan ID:230 (PRD-САЛА-480). Finished Good ID:217 xomashyodan qat\'iy ajratilgan.',
    notes: 'Aysberg barglari (bargin) va tayyor to\'g\'ralgan mahsulot xomashyo bilan birlashtirilmaydi.'
  },
  aysberg_leaf: {
    canonicalId: 'aysberg_leaf',
    inventoryIdentity: 'semi_iceberg_leaf',
    productFamily: 'family_iceberg',
    productType: 'SEMI_FINISHED',
    name: 'Салат Айсберг (лист)',
    standardUz: 'Aysberg bargi (tozalangan)',
    standardRu: 'Лист салата Айсберг',
    category: 'Yarim tayyor mahsulot',
    unit: 'kg',
    isRawMaterial: false,
    businessPurpose: 'Sexda tozalangan va saralangan bargli fraksiya. Xomashyo Aysberg bilan inventory identity jihatidan umuman aralashmaydi.',
    primaryDbProductId: null,
    associatedDbProductIds: [],
    sourceDocuments: ['ShopExpense:outputs', 'ShopExpense:materials'],
    mappingStatus: 'VERIFIED',
    evidence: 'Ishlab chiqarish chiqimi va xomashyo kirimi o\'rtasida alohida yarim tayyor fraksiya sifatida tasdiqlangan.',
    notes: 'Tashqi yashil barglar va tozalangan barglar butun Aysberg boshidan alohida saqlanadi.'
  },
  tomato: {
    canonicalId: 'tomato',
    inventoryIdentity: 'raw_tomato',
    productFamily: 'family_tomato',
    productType: 'RAW_MATERIAL',
    name: 'Томат',
    standardUz: 'Pomidor / Tomat (xomashyo)',
    standardRu: 'Томаты свежие (сырье)',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Sexga kiruvchi yangi pomidor xomashyosi',
    primaryDbProductId: 229,
    associatedDbProductIds: [229],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogdagi faol tasdiqlangan ID:229 (PRD-ТОМА-248). Finished Good ID:216 (tomat) xomashyodan qat\'iy ajratilgan.',
    notes: 'Qadoqlangan pomidor tayyor mahsulot hisoblanadi va xomashyo kirimiga qo\'shilmaydi.'
  },
  cabbage: {
    canonicalId: 'cabbage',
    inventoryIdentity: 'raw_cabbage',
    productFamily: 'family_cabbage',
    productType: 'RAW_MATERIAL',
    name: 'Капуста белокачанная',
    standardUz: 'Oq boshli karam',
    standardRu: 'Капуста белокочанная',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'ColeSlaw va boshqa salatlar uchun yangi oq boshli karam',
    primaryDbProductId: 233,
    associatedDbProductIds: [233],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona faol ID:233 (PRD-КАПУ-370) ga biriktirilgan. 12 kunlik 678.7 kg tafovut mavjud.',
    notes: 'ColeSlaw mahsulotiga sarflanadi.'
  },
  onion: {
    canonicalId: 'onion',
    inventoryIdentity: 'raw_onion',
    productFamily: 'family_onion',
    productType: 'RAW_MATERIAL',
    name: 'лук салатный белый',
    standardUz: 'Oq salat piyozi',
    standardRu: 'Лук салатный белый',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi salatlar uchun oq piyoz xomashyosi',
    primaryDbProductId: 234,
    associatedDbProductIds: [234],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:234 ga biriktirilgan.'
  },
  carrot: {
    canonicalId: 'carrot',
    inventoryIdentity: 'raw_carrot',
    productFamily: 'family_carrot',
    productType: 'RAW_MATERIAL',
    name: 'Морковь',
    standardUz: 'Qizil sabzi',
    standardRu: 'Морковь свежая',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi qizil sabzi xomashyosi',
    primaryDbProductId: 235,
    associatedDbProductIds: [235],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:235 ga biriktirilgan.'
  },
  cucumber: {
    canonicalId: 'cucumber',
    inventoryIdentity: 'raw_cucumber',
    productFamily: 'family_cucumber',
    productType: 'RAW_MATERIAL',
    name: 'Огурцы свежие',
    standardUz: 'Yangi bodring',
    standardRu: 'Огурцы свежие',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi bodring xomashyosi',
    primaryDbProductId: 288,
    associatedDbProductIds: [288],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:288 ga biriktirilgan.'
  },
  lemon: {
    canonicalId: 'lemon',
    inventoryIdentity: 'raw_lemon',
    productFamily: 'family_lemon',
    productType: 'RAW_MATERIAL',
    name: 'Лимон',
    standardUz: 'Limon',
    standardRu: 'Лимоны',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi limon xomashyosi',
    primaryDbProductId: 285,
    associatedDbProductIds: [285],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:285 ga biriktirilgan.'
  },
  celery: {
    canonicalId: 'celery',
    inventoryIdentity: 'raw_celery',
    productFamily: 'family_celery',
    productType: 'RAW_MATERIAL',
    name: 'Сельдерей',
    standardUz: 'Selderay',
    standardRu: 'Сельдерей',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi selderey xomashyosi',
    primaryDbProductId: 291,
    associatedDbProductIds: [291],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:291 ga biriktirilgan.'
  },
  rukkola: {
    canonicalId: 'rukkola',
    inventoryIdentity: 'raw_rukkola',
    productFamily: 'family_rukkola',
    productType: 'RAW_MATERIAL',
    name: 'Руккола',
    standardUz: 'Rukkola',
    standardRu: 'Руккола',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi rukkola ko\'kati xomashyosi',
    primaryDbProductId: 292,
    associatedDbProductIds: [292],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:292 ga biriktirilgan.'
  },
  lolloRosso: {
    canonicalId: 'lolloRosso',
    inventoryIdentity: 'raw_lollo_rosso',
    productFamily: 'family_lollo_rosso',
    productType: 'RAW_MATERIAL',
    name: 'Lollo Rosso',
    standardUz: 'Lollo Rosso salati',
    standardRu: 'Салат Лолло Россо',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Qizil salat xomashyosi',
    primaryDbProductId: 293,
    associatedDbProductIds: [293],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:293 ga biriktirilgan.'
  },
  spinach: {
    canonicalId: 'spinach',
    inventoryIdentity: 'raw_spinach',
    productFamily: 'family_spinach',
    productType: 'RAW_MATERIAL',
    name: 'Шпинат',
    standardUz: 'Shpinat',
    standardRu: 'Шпинат',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi shpinat ko\'kati xomashyosi',
    primaryDbProductId: 294,
    associatedDbProductIds: [294],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:294 ga biriktirilgan.'
  },
  mint: {
    canonicalId: 'mint',
    inventoryIdentity: 'raw_mint',
    productFamily: 'family_mint',
    productType: 'RAW_MATERIAL',
    name: 'Мята',
    standardUz: 'Yalpiz (Myata)',
    standardRu: 'Мята свежая',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Yangi yalpiz xomashyosi',
    primaryDbProductId: 295,
    associatedDbProductIds: [295],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Katalogda yagona ID:295 ga biriktirilgan.'
  },
  saladMix: {
    canonicalId: 'saladMix',
    inventoryIdentity: 'raw_salad_mix',
    productFamily: 'family_salad_mix',
    productType: 'RAW_MATERIAL',
    name: 'Микс салат',
    standardUz: 'Salat miks',
    standardRu: 'Микс салат',
    category: 'Xomashyo & Oziq-ovqat',
    unit: 'kg',
    isRawMaterial: true,
    businessPurpose: 'Tayyor qorishma uchun xomashyo.',
    primaryDbProductId: 296,
    associatedDbProductIds: [296],
    sourceDocuments: ['ShopArrival', 'IncomingRawMaterialAct', 'ShopExpense'],
    mappingStatus: 'VERIFIED',
    evidence: 'Tayyor qorishma uchun xomashyo.'
  },
  box_corrugated: {
    canonicalId: 'box_corrugated',
    inventoryIdentity: 'pkg_box_corrugated',
    productFamily: 'family_packaging',
    productType: 'PACKAGING',
    name: 'Коробка гофрированная',
    standardUz: 'Gofrokarton quti',
    standardRu: 'Коробка гофрокартон',
    category: 'Qadoqlash & Idishlar',
    unit: 'dona',
    isRawMaterial: false,
    businessPurpose: 'Mahsulotlarni qadoqlash uchun karton quti',
    primaryDbProductId: null,
    associatedDbProductIds: [],
    sourceDocuments: ['ShopArrival', 'ShopExpense:materials'],
    mappingStatus: 'MISSING',
    evidence: '14,000 quti zaxirasi tarixiy fallback sifatida mavjud bo\'lgan, lekin DBda rasmiy partiya bog\'lanishi yo\'q.'
  },
  hypochlorite_chlorine: {
    canonicalId: 'hypochlorite_chlorine',
    inventoryIdentity: 'chem_hypochlorite',
    productFamily: 'family_chemicals',
    productType: 'CHEMICAL',
    name: 'Гипохлорит натрия / Хлор',
    standardUz: 'Natriy gipoxlorit / Xlor',
    standardRu: 'Гипохлорит натрия / Хлор',
    category: 'Kimyoviy & Dezinfeksiya',
    unit: 'kg',
    isRawMaterial: false,
    businessPurpose: 'Sex dezinfeksiya vositasi',
    primaryDbProductId: null,
    associatedDbProductIds: [],
    sourceDocuments: ['ShopArrival', 'ShopExpense:materials'],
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
      return CANONICAL_PRODUCT_REGISTRY.aysberg_leaf
    }
    return CANONICAL_PRODUCT_REGISTRY.aysberg
  }

  // Tomato
  if (s.includes('томат') || s.includes('tomat') || s.includes('pomidor') || s.includes('помидор')) {
    return CANONICAL_PRODUCT_REGISTRY.tomato
  }

  // White cabbage
  if (s.includes('капуста') || s.includes('karam') || s.includes('cabbage')) {
    if (s.includes('брокколи') || s.includes('пекин') || s.includes('цветная') || s.includes('красн')) {
      return null
    }
    return CANONICAL_PRODUCT_REGISTRY.cabbage
  }

  // Onion
  if (s.includes('лук') || s.includes('piyoz') || s.includes('onion')) {
    return CANONICAL_PRODUCT_REGISTRY.onion
  }

  // Carrot
  if (s.includes('морков') || s.includes('sabzi') || s.includes('carrot')) {
    return CANONICAL_PRODUCT_REGISTRY.carrot
  }

  // Cucumber
  if (s.includes('огур') || s.includes('bodring') || s.includes('cucumber')) {
    return CANONICAL_PRODUCT_REGISTRY.cucumber
  }

  // Lemon
  if (s.includes('лимон') || s.includes('limon') || s.includes('lemon')) {
    return CANONICAL_PRODUCT_REGISTRY.lemon
  }

  // Celery
  if (s.includes('сельдер') || s.includes('selder') || s.includes('celery')) {
    return CANONICAL_PRODUCT_REGISTRY.celery
  }

  // Rukkola
  if (s.includes('руккол') || s.includes('rukkol') || s.includes('arugula')) {
    return CANONICAL_PRODUCT_REGISTRY.rukkola
  }

  // Lollo Rosso
  if (s.includes('лолло') || s.includes('lollo')) {
    return CANONICAL_PRODUCT_REGISTRY.lolloRosso
  }

  // Spinach
  if (s.includes('шпинат') || s.includes('shpinat') || s.includes('spinach')) {
    return CANONICAL_PRODUCT_REGISTRY.spinach
  }

  // Mint
  if (s.includes('мята') || s.includes('yalpiz') || s.includes('mint')) {
    return CANONICAL_PRODUCT_REGISTRY.mint
  }

  // Packaging / Box
  if (s.includes('короб') || s.includes('кароб') || s.includes('karobka')) {
    return CANONICAL_PRODUCT_REGISTRY.box_corrugated
  }

  // Chlorine / Hypochlorite
  if (s.includes('гипохлорит') || s.includes('хлор') || s.includes('chlor')) {
    return CANONICAL_PRODUCT_REGISTRY.hypochlorite_chlorine
  }

  return null
}
