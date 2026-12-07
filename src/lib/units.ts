export type ItemUnit = 'kg' | 'dona' | 'litr'

/**
 * Detects whether a product/material is measured in kg (weight) or dona (count/packaging) or litr.
 */
export function detectItemUnit(name: string, fallbackUnit?: string): ItemUnit {
  if (fallbackUnit) {
    const f = fallbackUnit.toLowerCase().trim()
    if (f === 'dona' || f === 'шт' || f === 'pcs' || f === 'donali' || f === 'ta') return 'dona'
    if (f === 'litr' || f === 'l' || f === 'литр') return 'litr'
    if (f === 'kg' || f === 'кг') return 'kg'
  }

  const lower = (name || '').toLowerCase()

  // Sanoq / qadoq / sarf vositalari (DONA / ШТ)
  const donaPatterns = [
    'пакет', 'paket', 'коробк', 'каробк', 'karobka', 'яшик', 'yashik',
    'стикер', 'stiker', 'этикетк', 'etiketka', 'перчатк', 'perchatka',
    'маск', 'maska', 'халат', 'xalat', 'шапк', 'shapka', 'бахил', 'baxila',
    'рукавадник', 'падон', 'поддон', 'салфетк', 'полотенц', 'бумага',
    'стрич', 'стрейч', 'скотч', 'штук', 'dona', 'donali'
  ]

  if (donaPatterns.some((p) => lower.includes(p))) {
    return 'dona'
  }

  if (lower.includes('litr') || lower.includes('литр')) {
    return 'litr'
  }

  // Standart xomashyo, sabzavot va eritmalar
  return 'kg'
}

/** True for kilogram units in any spelling used in the data (kg / кг / kilogram / килограмм). */
export function isKgUnit(unit: unknown): boolean {
  const u = String(unit ?? 'kg').trim().toLowerCase()
  return u === '' || u === 'kg' || u === 'кг' || u === 'kilogram' || u === 'килограмм'
}

/**
 * Translates measurement units (kg, dona, tn, litr, g) into Uzbek / Russian / English.
 */
export function localizeUnit(unit: unknown, lang: string = 'uz'): string {
  const raw = String(unit ?? 'kg').trim()
  const lower = raw.toLowerCase()
  const isRu = lang === 'ru'
  const isEn = lang === 'en'

  if (!lower || lower === 'kg' || lower === 'кг' || lower === 'kilogram' || lower === 'килограмм') {
    return isRu ? 'кг' : 'kg'
  }
  if (lower === 'dona' || lower === 'шт' || lower === 'шт.' || lower === 'pcs' || lower === 'pc' || lower === 'штук' || lower === 'donali' || lower === 'ta') {
    if (isRu) return 'шт'
    if (isEn) return 'pcs'
    return 'dona'
  }
  if (lower === 'tn' || lower === 't' || lower === 'т' || lower === 'тн' || lower === 'tonna' || lower === 'тонна') {
    if (isRu) return 'т'
    if (isEn) return 't'
    return 'tn'
  }
  if (lower === 'litr' || lower === 'l' || lower === 'л' || lower === 'литр') {
    if (isRu) return 'л'
    if (isEn) return 'L'
    return 'litr'
  }
  if (lower === 'g' || lower === 'г' || lower === 'gramm' || lower === 'грамм') {
    return isRu ? 'г' : 'g'
  }
  return raw
}
