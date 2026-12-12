// Shared definitions for the "Производственный отчет ЦЕХ" module.
// Used by BOTH the React components and the API routes so that the
// field names / template layout never drift apart.

export const normKey = (s: any) => String(s ?? '').toLowerCase().replace(/\s+/g, '')

export const isDateStr = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export const toNum = (v: any): number => {
  if (v === null || v === undefined || v === '') return 0
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

/**
 * Universal Excel sana o'quvchi (Short & Long date, Serial, Date object).
 * Korxona standarti: KUN / OY / YIL (DD.MM.YYYY yoki DD/MM/YYYY).
 */
export function parseExcelDate(val: any): string {
  if (val === null || val === undefined || val === '') return ''
  if (typeof val === 'object' && val.result !== undefined && val.result !== null) {
    val = val.result
  }

  // 1. Agar JavaScript Date obyekti bo'lsa (UTC uslubida xavfsiz olish)
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return ''
    const y = val.getUTCFullYear()
    const m = String(val.getUTCMonth() + 1).padStart(2, '0')
    const d = String(val.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  // 2. Agar Excel serial number bo'lsa (masalan 45547)
  if (typeof val === 'number') {
    if (val > 30000 && val < 65000) {
      const d = new Date(Math.round((val - 25569) * 86400 * 1000))
      const y = d.getUTCFullYear()
      const m = String(d.getUTCMonth() + 1).padStart(2, '0')
      const day = String(d.getUTCDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }
  }

  let s = String(val).trim().toLowerCase()
  s = s.replace(/(г\.|года|год|йили|й\.|yili|г)/g, '').trim()

  // 3. Agar allaqachon ISO YYYY-MM-DD bo'lsa
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number)
    if (m > 12 && d <= 12) {
      return `${y}-${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}`
    }
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return s
  }

  // 4. "Dlinniy sana" (Long Date): Masalan "12 сентября 2025", "12-sentabr 2025", "12 September 2025"
  const monthMap: Record<string, string> = {
    'янв': '01', 'jan': '01', 'yan': '01',
    'фев': '02', 'feb': '02', 'fev': '02',
    'мар': '03', 'mar': '03',
    'апр': '04', 'apr': '04',
    'май': '05', 'мая': '05', 'may': '05',
    'июн': '06', 'jun': '06', 'iyun': '06',
    'июл': '07', 'jul': '07', 'iyul': '07',
    'авг': '08', 'aug': '08', 'avg': '08',
    'сен': '09', 'sep': '09', 'sen': '09',
    'окт': '10', 'oct': '10', 'okt': '10',
    'ноя': '11', 'nov': '11', 'noy': '11',
    'дек': '12', 'dec': '12'
  }

  for (const [prefix, monthNum] of Object.entries(monthMap)) {
    if (s.includes(prefix)) {
      const match = s.match(/(\d{1,2})[^\d]+(?:[a-zа-яё]+)[^\d]+(\d{4})/)
      if (match) {
        const day = match[1].padStart(2, '0')
        const year = match[2]
        return `${year}-${monthNum}-${day}`
      }
    }
  }

  // 5. "Karotkiy sana" (Short Date): DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY
  const parts = s.split(/[\.\/\-]/).map((p) => p.trim())
  if (parts.length === 3) {
    let [p1, p2, p3] = parts
    // Agar YYYY/MM/DD bo'lsa:
    if (p1.length === 4) {
      let m = parseInt(p2, 10)
      let d = parseInt(p3, 10)
      if (m > 12 && d <= 12) { const t = m; m = d; d = t }
      return `${p1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
    // Agar yil oxirida bo'lsa:
    if (p3.length === 2) p3 = '20' + p3
    if (p3.length === 4) {
      let n1 = parseInt(p1, 10) // odatda Kun (DD)
      let n2 = parseInt(p2, 10) // odatda Oy (MM)
      if (!isNaN(n1) && !isNaN(n2)) {
        let day = n1
        let month = n2
        if (month > 12 && day <= 12) {
          // Swap: masalan 09/15/2025 -> month=9, day=15
          month = n1
          day = n2
        }
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          return `${p3}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        }
      }
    }
  }

  return ''
}

export function formatDMY(dateStr: any): string {
  if (!dateStr || typeof dateStr !== 'string') return ''
  const parts = dateStr.split('-')
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`
  }
  return dateStr
}

/**
 * Sanani oy nomi bilan uzun formatda ko'rsatish (Long Date format).
 * Misol: "2026-08-03" -> Uzbek: "3-avgust, 2026", Russian: "3 августа 2026 г."
 */
export function formatLongDate(dateStr: any, lang: string = 'uz'): string {
  if (!dateStr || typeof dateStr !== 'string') return ''
  let y = '', m = '', d = ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parts = dateStr.split('-')
    y = parts[0]
    m = parts[1]
    d = parts[2]
  } else {
    const parsed = parseExcelDate(dateStr)
    if (parsed && /^\d{4}-\d{2}-\d{2}$/.test(parsed)) {
      const parts = parsed.split('-')
      y = parts[0]
      m = parts[1]
      d = parts[2]
    } else {
      return String(dateStr)
    }
  }

  const dayNum = parseInt(d, 10)
  if (isNaN(dayNum)) return String(dateStr)

  const uzMonths: Record<string, string> = {
    '01': 'yanvar',
    '02': 'fevral',
    '03': 'mart',
    '04': 'aprel',
    '05': 'may',
    '06': 'iyun',
    '07': 'iyul',
    '08': 'avgust',
    '09': 'sentabr',
    '10': 'oktabr',
    '11': 'noyabr',
    '12': 'dekabr',
  }
  const ruMonths: Record<string, string> = {
    '01': 'января',
    '02': 'февраля',
    '03': 'марта',
    '04': 'апреля',
    '05': 'мая',
    '06': 'июня',
    '07': 'июля',
    '08': 'августа',
    '09': 'сентября',
    '10': 'октября',
    '11': 'ноября',
    '12': 'декабря',
  }

  if (lang === 'ru') {
    const monthName = ruMonths[m] || m
    return `${dayNum} ${monthName} ${y} г.`
  } else {
    const monthName = uzMonths[m] || m
    return `${dayNum}-${monthName}, ${y}`
  }
}

// -----------------------------------------------------------------------------
// TAB 2: Расход (flat per-day totals) -> ShopExpense.materials
// -----------------------------------------------------------------------------
export interface ExpenseField {
  field: string
  label: string
  unit: string
  aliases: string[] // first alias is the canonical key written to the DB
  /** a column set of its own on the issues page (gloves & hygiene) */
  group?: 'hygiene'
}

export const EXPENSE_FIELDS: ExpenseField[] = [
  { field: 'iceberg', label: 'Айсберг', unit: 'кг', aliases: ['Айсберг', 'Салат Айсберг', 'Айзберг', 'Салат Айзберг', 'Aysberg', 'Ayzberg', 'Salat Aysberg'] },
  { field: 'tomatoes', label: 'ТОМАТЫ', unit: 'кг', aliases: ['ТОМАТЫ', 'Томаты', 'Помидоры'] },
  { field: 'onion', label: 'Лук', unit: 'кг', aliases: ['Лук', 'Лук салатный белый'] },
  { field: 'cabbage', label: 'Капуста', unit: 'кг', aliases: ['Капуста', 'Капуста белокочанная'] },
  { field: 'carrot', label: 'Морковь', unit: 'кг', aliases: ['Морковь'] },
  { field: 'lemon', label: 'Лимон', unit: 'кг', aliases: ['Лимон', 'Лимоны'] },
  { field: 'cucumber', label: 'Огурцы свежие', unit: 'кг', aliases: ['Огурцы свежие', 'Огурцы', 'Огурец'] },
  { field: 'bag', label: 'Пакет', unit: 'шт', aliases: ['Пакет'] },
  { field: 'box', label: 'Коробки', unit: 'шт', aliases: ['Коробки'] },
  { field: 'chlorine', label: 'Хлор', unit: 'кг', aliases: ['Хлор', 'Гипохлорит'] },
  { field: 'sorbat', label: 'Сорбат', unit: 'кг', aliases: ['Сорбат', 'Сорбат калия'] },
  { field: 'benzoat', label: 'Бензоат', unit: 'кг', aliases: ['Бензоат', 'Бензоат натрия'] },
  // one item: the shop's «Уксус» is the received «КИСЛОТА УКСУСНАЯ», written under that name (owner, 2026-12-10)
  { field: 'vinegar', label: 'КИСЛОТА УКСУСНАЯ', unit: 'кг', aliases: ['КИСЛОТА УКСУСНАЯ', 'Уксус', 'Уксусная кислота'] },
  { field: 'taygeta', label: 'Тайгета 218', unit: 'л', aliases: ['Тайгета 218', 'Тайгета'] },
  { field: 'boxDefect', label: 'Коробки БРАК', unit: 'шт', aliases: ['Коробки БРАК', 'Коробки2 БРАК', 'Коробки 2 БРАК'] },
  // defective bags by type (owner, 2026-12-10); until then one «Пакет БРАК» number without the type
  { field: 'bagDefect30x35', label: 'Пакеты 30×35 БРАК', unit: 'шт', aliases: ['Пакеты 30×35 БРАК', 'Пакеты 30x35 БРАК', 'Пакет 30×35 БРАК'] },
  { field: 'bagDefect30x30', label: 'Пакеты 30×30 БРАК', unit: 'шт', aliases: ['Пакеты 30×30 БРАК', 'Пакеты 30x30 БРАК', 'Пакет 30×30 БРАК'] },
  { field: 'bagDefectLemon', label: 'Пакеты для лимона 30×25 БРАК', unit: 'шт', aliases: ['Пакеты для лимона 30×25 БРАК', 'Пакет Лимон 30-25 БРАК'] },
  { field: 'bagDefectIceberg', label: 'Пакеты для айсберга БРАК', unit: 'шт', aliases: ['Пакеты для айсберга БРАК', 'Пакет Айсберг БРАК'] },
  { field: 'bagDefectTrash', label: 'Мусорные пакеты БРАК', unit: 'шт', aliases: ['Мусорные пакеты БРАК', 'Мусорный пакет БРАК'] },
  { field: 'ses', label: 'СЕС', unit: 'кг', aliases: ['СЕС', 'SES'] },
  { field: 'kitchen', label: 'КУХНЯ', unit: 'кг', aliases: ['КУХНЯ', 'Кухня', 'Ошхона'] },
  { field: 'lolloRosso', label: 'Lollo Rosso', unit: 'кг', aliases: ['Lollo Rosso', 'Лолло Россо'] },
  { field: 'rukkola', label: 'Руккола', unit: 'кг', aliases: ['Руккола', 'Рукола'] },
  { field: 'spinach', label: 'Шпинат', unit: 'кг', aliases: ['Шпинат'] },
  { field: 'mint', label: 'Мята', unit: 'кг', aliases: ['Мята'] },
  { field: 'celery', label: 'Сельдерей', unit: 'кг', aliases: ['Сельдерей'] },
  { field: 'icebergLeaf', label: 'Айсберг (листовой)', unit: 'кг', aliases: ['Айсберг (листовой)', 'Листовой айсберг'] },
  // gloves, hygiene and disinfectants issued to the shop (owner, 2026-12-10): until then their use was
  // written nowhere, so their stock could not be known. Shown as their own column set on the issues page.
  { field: 'glovesL', label: 'Перчатки нитриловые (L)', unit: 'шт', aliases: ['Перчатки нитриловые (L)'], group: 'hygiene' },
  { field: 'glovesM', label: 'Перчатки нитриловые (M)', unit: 'шт', aliases: ['Перчатки нитриловые (M)'], group: 'hygiene' },
  { field: 'mask', label: 'Маска гигиеническая', unit: 'шт', aliases: ['Маска гигиеническая'], group: 'hygiene' },
  { field: 'capWhite', label: 'Шапочка одноразовая белая', unit: 'шт', aliases: ['Шапочка одноразовая белая'], group: 'hygiene' },
  { field: 'capGreen', label: 'Шапочка одноразовая зеленая', unit: 'шт', aliases: ['Шапочка одноразовая зеленая'], group: 'hygiene' },
  { field: 'coat', label: 'Халат медицинский', unit: 'шт', aliases: ['Халат медицинский'], group: 'hygiene' },
  { field: 'shoeCovers', label: 'Бахилы', unit: 'шт', aliases: ['Бахилы'], group: 'hygiene' },
  { field: 'sleevesWhite', label: 'Нарукавники белые', unit: 'шт', aliases: ['Нарукавники белые'], group: 'hygiene' },
  { field: 'sleevesBlack', label: 'Нарукавники черные', unit: 'шт', aliases: ['Нарукавники черные'], group: 'hygiene' },
  { field: 'paperTowels', label: 'Полотенца бумажные', unit: 'шт', aliases: ['Полотенца бумажные'], group: 'hygiene' },
  { field: 'toiletPaper', label: 'Туалетная бумага', unit: 'шт', aliases: ['Туалетная бумага'], group: 'hygiene' },
  { field: 'napkins', label: 'Салфетки бумажные столовые', unit: 'шт', aliases: ['Салфетки бумажные столовые'], group: 'hygiene' },
  { field: 'sumaBac', label: 'Suma Bac', unit: 'шт', aliases: ['Suma Bac'], group: 'hygiene' },
  { field: 'solides', label: 'Solides', unit: 'шт', aliases: ['Solides'], group: 'hygiene' },
  { field: 'alcoplus', label: 'Антисептик Alcoplus', unit: 'шт', aliases: ['Антисептик Alcoplus'], group: 'hygiene' },
]

/** the issues of gloves, hygiene and disinfectants: their own column set */
export const HYGIENE_EXPENSE_FIELDS = EXPENSE_FIELDS.filter((f) => f.group === 'hygiene')
/** the issues table's own columns (raw materials, packaging, chemicals, brak) */
export const MAIN_EXPENSE_FIELDS = EXPENSE_FIELDS.filter((f) => f.group !== 'hygiene')

/** a defect column of the issues table (shown in red) */
export const isDefectField = (field: string) => /Defect/.test(field)

/**
 * Defective packaging written on a day's issues, and the product each belongs to. Every field is one number
 * read once (its first alias found): «Коробки2 БРАК» and «Пакет 2 БРАК» repeat the first column on every
 * day both are written. The boxes are the corrugated ones; the bags until 2026-12-10 carry no type.
 */
export const PACKAGING_DEFECTS: { field: string; aliases: string[]; canonicalId: string }[] = [
  { field: 'boxDefect', aliases: ['Коробки БРАК', 'Коробки2 БРАК', 'Коробки 2 БРАК'], canonicalId: 'pkg_box_corrugated' },
  { field: 'bagDefect30x35', aliases: ['Пакеты 30×35 БРАК', 'Пакеты 30x35 БРАК', 'Пакет 30×35 БРАК'], canonicalId: 'pkg_bag_30x35' },
  { field: 'bagDefect30x30', aliases: ['Пакеты 30×30 БРАК', 'Пакеты 30x30 БРАК', 'Пакет 30×30 БРАК'], canonicalId: 'pkg_bag_30x30' },
  { field: 'bagDefectLemon', aliases: ['Пакеты для лимона 30×25 БРАК', 'Пакет Лимон 30-25 БРАК'], canonicalId: 'pkg_bag_lemon' },
  { field: 'bagDefectIceberg', aliases: ['Пакеты для айсберга БРАК', 'Пакет Айсберг БРАК'], canonicalId: 'pkg_bag_iceberg' },
  { field: 'bagDefectTrash', aliases: ['Мусорные пакеты БРАК', 'Мусорный пакет БРАК'], canonicalId: 'pkg_bag_trash' },
  { field: 'bagDefect', aliases: ['Пакет БРАК', 'Пакет 2 БРАК', 'Пакет2 БРАК'], canonicalId: 'pkg_bag_general' },
]
const PACKAGING_DEFECT_KEYS = new Set(PACKAGING_DEFECTS.flatMap((f) => f.aliases.map(normKey)))
export const isPackagingDefectKey = (key: string) => PACKAGING_DEFECT_KEYS.has(normKey(key))

/** defective packaging of one day by product; `sources` are read in order (the issues row first) */
export function packagingDefectsOf(sources: Array<Record<string, unknown> | null | undefined>): Map<string, number> {
  const out = new Map<string, number>()
  const maps = sources.filter(Boolean).map((m) => {
    const n = new Map<string, unknown>()
    for (const [k, v] of Object.entries(m as Record<string, unknown>)) n.set(normKey(k), v)
    return n
  })
  for (const f of PACKAGING_DEFECTS) {
    let qty = 0
    for (const m of maps) {
      for (const a of f.aliases) {
        const v = toNum(m.get(normKey(a)))
        if (v > 0) { qty = v; break }
      }
      if (qty > 0) break
    }
    if (qty > 0) out.set(f.canonicalId, (out.get(f.canonicalId) || 0) + qty)
  }
  return out
}

/** DB record -> flat row used by the Tab 2 table. */
export function readExpenseRow(rec: {
  date: string
  materials?: any
  createdAt?: any
  updatedAt?: any
  isEdited?: boolean
  editReason?: string | null
  editedAt?: any
  editedBy?: string | null
}) {
  const materials = (rec.materials || {}) as Record<string, any>
  const normalized: Record<string, any> = {}
  for (const [k, v] of Object.entries(materials)) normalized[normKey(k)] = v
  const row: Record<string, any> = {
    date: rec.date,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    isEdited: Boolean(rec.isEdited),
    editReason: rec.editReason || null,
    editedAt: rec.editedAt || null,
    editedBy: rec.editedBy || null,
  }
  for (const f of EXPENSE_FIELDS) {
    let val: any = 0
    for (const a of f.aliases) {
      const hit = normalized[normKey(a)]
      if (hit !== undefined && hit !== null) {
        val = hit
        break
      }
    }
    row[f.field] = toNum(val)
  }
  return row
}

/**
 * Apply an edited Tab 2 row on top of the stored materials.
 * Materials that are not part of the table (Мята, Шпинат, ...) are kept untouched.
 */
export function applyExpenseRow(existing: any, row: Record<string, any>) {
  const materials: Record<string, any> = { ...(existing || {}) }
  for (const f of EXPENSE_FIELDS) {
    const aliasSet = new Set(f.aliases.map(normKey))
    const existingKeys = Object.keys(materials).filter((k) => aliasSet.has(normKey(k)))
    const value = toNum(row[f.field])
    if (value === 0) {
      existingKeys.forEach((k) => delete materials[k])
    } else {
      const targetKey = existingKeys[0] || f.aliases[0]
      existingKeys.slice(1).forEach((k) => delete materials[k])
      materials[targetKey] = value
    }
  }
  return materials
}

// -----------------------------------------------------------------------------
// TAB KITCHEN: Расход на кухню персонала (Xodimlar oshxonasi chiqimi)
// Stored in ShopExpense.balances.kitchen with total synced to materials['КУХНЯ']
// -----------------------------------------------------------------------------
export interface KitchenExpenseField {
  field: string
  label: string
  labelUz: string
  unit: string
}

export const KITCHEN_EXPENSE_FIELDS: KitchenExpenseField[] = [
  { field: 'tomatoes', label: 'Томаты', labelUz: 'Pomidor', unit: 'кг' },
  { field: 'cucumber', label: 'Огурцы', labelUz: 'Bodring', unit: 'кг' },
  { field: 'onion', label: 'Лук', labelUz: 'Piyoz', unit: 'кг' },
  { field: 'cabbage', label: 'Капуста', labelUz: 'Karam', unit: 'кг' },
  { field: 'carrot', label: 'Морковь', labelUz: 'Sabzi', unit: 'кг' },
  { field: 'iceberg', label: 'Айсберг', labelUz: 'Aysberg', unit: 'кг' },
  { field: 'lemon', label: 'Лимон', labelUz: 'Limon', unit: 'кг' },
  { field: 'greens', label: 'Зелень', labelUz: "Ko'katlar", unit: 'кг' },
  { field: 'potato', label: 'Картошка', labelUz: 'Kartoshka', unit: 'кг' },
  { field: 'meat', label: 'Мясо', labelUz: "Go'sht", unit: 'кг' },
  { field: 'rice', label: 'Рис', labelUz: 'Guruch', unit: 'кг' },
  { field: 'oil', label: 'Масло', labelUz: "Yog'", unit: 'л' },
  { field: 'sugar', label: 'Сахар', labelUz: 'Shakar', unit: 'кг' },
  { field: 'salt', label: 'Соль', labelUz: 'Tuz', unit: 'кг' },
  { field: 'tea', label: 'Чай', labelUz: 'Choy', unit: 'кг' },
  { field: 'other', label: 'Прочее', labelUz: 'Boshqa', unit: 'кг' },
]

/** DB record -> flat row used by the Kitchen Expense table */
export function readKitchenExpenseRow(rec: {
  date: string
  materials?: any
  balances?: any
  createdAt?: any
  updatedAt?: any
  isEdited?: boolean
  editReason?: string | null
  editedAt?: any
  editedBy?: string | null
}) {
  const balances = (rec.balances || {}) as Record<string, any>
  const kitchenData = (balances.kitchen || {}) as Record<string, any>

  const row: Record<string, any> = {
    date: rec.date,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    isEdited: Boolean(rec.isEdited || kitchenData.isEdited),
    editReason: rec.editReason || kitchenData.editReason || null,
    editedAt: rec.editedAt || kitchenData.editedAt || null,
    editedBy: rec.editedBy || kitchenData.editedBy || null,
  }

  let totalKg = 0
  for (const f of KITCHEN_EXPENSE_FIELDS) {
    const val = toNum(kitchenData[f.field])
    row[f.field] = val
    totalKg += val
  }

  // If kitchen breakdown is empty but materials['КУХНЯ'] had a historical value:
  if (totalKg === 0 && rec.materials) {
    const materials = rec.materials as Record<string, any>
    const legacyKitchen = toNum(materials['КУХНЯ'] || materials['Кухня'] || materials['Ошхона'])
    if (legacyKitchen > 0) {
      row['other'] = legacyKitchen
      totalKg = legacyKitchen
    }
  }

  row['total'] = totalKg
  return row
}

/** Apply edited kitchen row into ShopExpense.balances.kitchen and return total */
export function applyKitchenExpenseRow(existingBalances: any, row: Record<string, any>) {
  const balances = { ...(existingBalances || {}) }
  const currentKitchen = { ...(balances.kitchen || {}) }

  let totalKg = 0
  for (const f of KITCHEN_EXPENSE_FIELDS) {
    const val = toNum(row[f.field])
    currentKitchen[f.field] = val
    totalKg += val
  }
  currentKitchen.totalKg = totalKg

  if (row.editReason) {
    currentKitchen.isEdited = true
    currentKitchen.editReason = row.editReason
    currentKitchen.editedAt = new Date().toISOString()
    if (row.editedBy) currentKitchen.editedBy = row.editedBy
  }

  balances.kitchen = currentKitchen
  return { balances, totalKg }
}

// -----------------------------------------------------------------------------
// TAB GP: Выпуск готовой продукции (ГП) -> ShopExpense.outputs
// -----------------------------------------------------------------------------
export interface GPField {
  field: string
  label: string
  unit: string
  aliases: string[]
}

export const GP_FIELDS: GPField[] = [
  { field: 'iceberg', label: 'Айсберг', unit: 'кг', aliases: ['Айсберг', 'Салат Айсберг', 'Салат Айсберг нарезанный', 'Айзберг', 'Салат Айзберг', 'Aysberg', 'Ayzberg', 'Salat Aysberg'] },
  { field: 'tomatoes', label: 'ТОМАТЫ', unit: 'кг', aliases: ['ТОМАТЫ', 'Томаты', 'Томаты целые'] },
  { field: 'onion', label: 'Лук', unit: 'кг', aliases: ['Лук', 'Лук салатный белый', 'Лук салатный белый нарезанный'] },
  { field: 'coleslaw', label: 'Коул Слоу', unit: 'кг', aliases: ['Коул Слоу', 'Салат Коул Слоу'] },
  { field: 'lemon', label: 'Лимон', unit: 'кг', aliases: ['Лимон'] },
  { field: 'cucumbers', label: 'Огурцы свежие', unit: 'кг', aliases: ['Огурцы свежие', 'Огурцы'] },
  { field: 'mixSalad', label: 'Микс салат', unit: 'кг', aliases: ['Микс салат'] },
  { field: 'mint', label: 'Мята', unit: 'кг', aliases: ['Мята'] },
  { field: 'celery', label: 'Сельдерей', unit: 'кг', aliases: ['Сельдерей'] },
  { field: 'icebergLeaf', label: 'Айсберг (листовой)', unit: 'кг', aliases: ['Айсберг (листовой)', 'Айсберг листовой'] },
]

export function readGPRow(rec: {
  date: string
  outputs?: any
  createdAt?: any
  updatedAt?: any
  isEdited?: boolean
  editReason?: string | null
  editedAt?: any
  editedBy?: string | null
}) {
  const outputs = (rec.outputs || {}) as Record<string, any>
  const normalized: Record<string, any> = {}
  for (const [k, v] of Object.entries(outputs)) {
    const val = typeof v === 'object' && v !== null ? ((v as any).kg ?? (v as any).val ?? 0) : v
    normalized[normKey(k)] = val
  }
  const row: Record<string, any> = {
    date: rec.date,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    isEdited: Boolean(rec.isEdited),
    editReason: rec.editReason || null,
    editedAt: rec.editedAt || null,
    editedBy: rec.editedBy || null,
  }
  for (const f of GP_FIELDS) {
    let val: any = 0
    for (const a of f.aliases) {
      const hit = normalized[normKey(a)]
      if (hit !== undefined && hit !== null) {
        val = hit
        break
      }
    }
    row[f.field] = toNum(val)
  }
  return row
}

export function applyGPRow(existingOutputs: any, row: Record<string, any>) {
  const outputs: Record<string, any> = { ...(existingOutputs || {}) }
  for (const f of GP_FIELDS) {
    const aliasSet = new Set(f.aliases.map(normKey))
    const existingKeys = Object.keys(outputs).filter((k) => aliasSet.has(normKey(k)))
    const value = toNum(row[f.field])
    const targetKey = existingKeys[0] || f.aliases[0]
    
    if (value === 0) {
      existingKeys.forEach((k) => delete outputs[k])
    } else {
      existingKeys.slice(1).forEach((k) => delete outputs[k])
      if (typeof outputs[targetKey] === 'object' && outputs[targetKey] !== null) {
        outputs[targetKey] = { ...outputs[targetKey], kg: value }
      } else {
        outputs[targetKey] = { kg: value }
      }
    }
  }
  return outputs
}

// -----------------------------------------------------------------------------
// TAB 3: daily workshop report -> ShopExpense.balances.report
// (kept under its own key so it never mixes with the noisy imported matrix)
// -----------------------------------------------------------------------------
export const RAW_ROWS = [
  'Салат Айсберг',
  'Томаты',
  'Лук салатный белый',
  'Капуста/Морковь',
  'Лимон',
  'Пакет вакуумный 30*35',
  'Коробка из гофрокартона',
  'Этикетка 56*60',
]

export interface MatrixCol {
  key: string
  label: string
  green?: boolean
}

export const MATRIX_COLS: MatrixCol[] = [
  { key: 'Приход в цех', label: 'Приход в цех' },
  { key: 'Салат Айсберг нарезанный', label: 'Салат Айсберг нарезанный' },
  { key: 'Томаты целые', label: 'Томаты целые' },
  { key: 'Лук салатный белый нарезанный', label: 'Лук салатный белый нарезанный' },
  { key: 'Капуста', label: 'Капуста' },
  { key: 'Морковь', label: 'Морковь' },
  { key: 'СЭС', label: 'СЭС', green: true },
  { key: 'КУХНЯ', label: 'КУХНЯ', green: true },
]

// Highlighted (yellow) "main" cells of the Excel template
export const MATRIX_HIGHLIGHT: Record<string, string[]> = {
  'Салат Айсберг': ['Салат Айсберг нарезанный'],
  'Томаты': ['Томаты целые'],
  'Лук салатный белый': ['Лук салатный белый нарезанный'],
  'Капуста/Морковь': ['Капуста', 'Морковь'],
  'Лимон': ['СЭС', 'КУХНЯ'],
}

export const OUTPUT_ROWS = [
  'Салат Айсберг нарезанный',
  'Томаты целые',
  'Лук салатный белый нарезанный',
  'Коул Слоу',
  'Лимон',
  'Огурцы свежие',
  'Микс салат',
  'Мята',
  'Сельдерей',
  'Айсберг (листовой)',
]

export const OUTPUT_FIELDS = [
  { key: 'kg', label: 'Кол-во ГП, кг', main: true },
  { key: 'upakovki', label: 'Упаковки, шт' },
  { key: 'korobki', label: 'Коробки, шт' },
  { key: 'ses', label: 'Кол-во ГП, кг СЭС', green: true },
  { key: 'kitchen', label: 'Кол-во ГП, кг КУХНЯ', green: true },
] as const

export type OutputFieldKey = (typeof OUTPUT_FIELDS)[number]['key']

export const BALANCE_COLS = [
  { key: 'iceberg', label: 'Салат Айсберг' },
  { key: 'tomato', label: 'Томат' },
  { key: 'onion', label: 'Лук салатный белый' },
  { key: 'cabbage', label: 'Капуста белокачанная' },
  { key: 'carrot', label: 'Морковь' },
  { key: 'lemon', label: 'Лимон' },
  { key: 'cucumber', label: 'Огурцы свежие' },
  { key: 'lolloRosso', label: 'Lollo Rosso' },
  { key: 'rukkola', label: 'Руккола' },
  { key: 'spinach', label: 'Шпинат' },
  { key: 'mint', label: 'Мята' },
  { key: 'celery', label: 'Сельдерей' },
]

export const BALANCE_ROWS = [
  { key: 'start', label: 'остатка начало дня' },
  { key: 'income', label: 'приход' },
  { key: 'expense', label: 'расход' },
  { key: 'end', label: 'остатка конец дня' },
] as const

/**
 * Matches any raw material nomenclature or alias to one of the 12 core "Сырье"
 * daily balance keys (iceberg, tomato, onion, cabbage, carrot, lemon, cucumber,
 * lolloRosso, rukkola, spinach, mint, celery).
 * Strictly excludes packaging (пакет, коробка, этикетка), chemicals (кислота, хлор, etc.),
 * red cabbage (Капуста Красная), and finished goods (Коул Слоу, Микс салат).
 */
export function matchSyrye12Key(rawName: any): string | null {
  const s = String(rawName ?? '').trim().toLowerCase()
  if (!s) return null

  // Exclude packaging items that contain vegetable names (e.g. "Полиэтиленовые пакеты для томатов", "Пакет Лимон")
  if (
    s.includes('пакет') ||
    s.includes('короб') ||
    s.includes('кароб') ||
    s.includes('karobka') ||
    s.includes('этикет') ||
    s.includes('стрич') ||
    s.includes('яшик') ||
    s.includes('падон') ||
    s.includes('скотч')
  ) {
    return null
  }

  // Exclude chemicals & acids (e.g. "лимонная кислота", "КИСЛОТА УКСУСНАЯ")
  if (
    s.includes('кислот') ||
    s.includes('уксус') ||
    s.includes('хлор') ||
    s.includes('гипохлорит') ||
    s.includes('сорбат') ||
    s.includes('бензоат') ||
    s.includes('тайгета') ||
    s.includes('divosan') ||
    s.includes('suma') ||
    s.includes('alco') ||
    s.includes('solides')
  ) {
    return null
  }

  // Exclude red cabbage & finished salad mixes
  if (
    s.includes('красная') ||
    s.includes('красн') ||
    s.includes('qizil') ||
    s.includes('коул') ||
    s.includes('микс')
  ) {
    return null
  }

  if (s === 'iceberg' || s === 'icebergleaf' || s.includes('айсберг') || s.includes('айзберг') || s.includes('aysberg') || s.includes('ayzberg')) {
    return 'iceberg'
  }
  if (s === 'tomato' || s === 'tomatoes' || s.includes('томат') || s.includes('помидор') || s.includes('pomidor')) {
    return 'tomato'
  }
  if (s === 'onion' || s.includes('лук') || s.includes('пиёз') || s.includes('piyoz')) {
    return 'onion'
  }
  if (s === 'cabbage' || s.includes('капуст') || s.includes('карам') || s.includes('karam')) {
    return 'cabbage'
  }
  if (s === 'carrot' || s.includes('морков') || s.includes('сабзи') || s.includes('sabzi')) {
    return 'carrot'
  }
  if (s === 'lemon' || s.includes('лимон') || s.includes('limon')) {
    return 'lemon'
  }
  if (s === 'cucumber' || s === 'cucumbers' || s.includes('огурц') || s.includes('огурец') || s.includes('бодринг') || s.includes('bodring')) {
    return 'cucumber'
  }
  if (s === 'lollorosso' || s.includes('lollo') || s.includes('лолло')) {
    return 'lolloRosso'
  }
  if (s === 'rukkola' || s.includes('руккол') || s.includes('рукол') || s.includes('rukkola')) {
    return 'rukkola'
  }
  if (s === 'spinach' || s.includes('шпинат') || s.includes('shpinat') || s.includes('ismaloq')) {
    return 'spinach'
  }
  if (s === 'mint' || s.includes('мята') || s.includes('мят') || s.includes('yalpiz') || s.includes('myata')) {
    return 'mint'
  }
  if (s === 'celery' || s.includes('сельдерей') || s.includes('сельдер') || s.includes('selderey') || s.includes('selderiy')) {
    return 'celery'
  }

  return null
}

/**
 * Extracts the latest confirmed closing balances ("остатка конец дня") and its date
 * from a list of ShopExpense records. Supports both `balances.report.balances.end`
 * and top-level `balances.end`.
 */
export function getLatestSyryeClosingBalances(
  expenses: Array<{ date: string; balances?: any }>
): { latestDate: string; endBalances: Record<string, number> } {
  const sorted = [...(expenses || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  for (const exp of sorted) {
    const b = (exp?.balances || {}) as Record<string, any>
    const repEnd = b?.report?.balances?.end
    const topEnd = b?.end
    const candidate = repEnd && Object.keys(repEnd).length > 0 ? repEnd : topEnd && Object.keys(topEnd).length > 0 ? topEnd : null
    if (candidate && Object.keys(candidate).length > 0) {
      const normalizedEnd: Record<string, number> = {}
      for (const [k, v] of Object.entries(candidate)) {
        const syryeKey = matchSyrye12Key(k) || k
        const num = Math.round(toNum(v) * 100) / 100
        normalizedEnd[syryeKey] = num < 0 && Math.abs(num) < 0.05 ? 0 : Math.max(0, num)
      }
      return { latestDate: exp.date, endBalances: normalizedEnd }
    }
  }
  return { latestDate: '', endBalances: {} }
}

// % of raw material losses: (raw - finished) / raw * 100
export const PERCENT_COLS = [
  'Салат Айсберг нарезанный',
  'Томаты целые',
  'Лук салатный белый нарезанный',
  'Коул Слоу',
  'Лимон',
]

export interface PercentRowDef {
  name: string
  norm: string
  /** index into PERCENT_COLS; undefined => not auto-calculated */
  col?: number
  /** raw consumption cells [matrixRow, matrixCol] that are summed */
  raw?: [string, string][]
}

export const PERCENT_ROWS: PercentRowDef[] = [
  { name: 'Салат Айсберг', norm: '25-35', col: 0, raw: [['Салат Айсберг', 'Салат Айсберг нарезанный']] },
  { name: 'Томаты', norm: '15', col: 1, raw: [['Томаты', 'Томаты целые']] },
  { name: 'Лук салатный белый', norm: '20-25', col: 2, raw: [['Лук салатный белый', 'Лук салатный белый нарезанный']] },
  { name: 'Капуста/Морковь', norm: '', col: 3, raw: [['Капуста/Морковь', 'Капуста'], ['Капуста/Морковь', 'Морковь']] },
  { name: 'Лимон', norm: '', col: 4, raw: [['Лимон', 'СЭС'], ['Лимон', 'КУХНЯ']] },
  { name: 'Пакет вакуумный (Салат Айсберг)', norm: '12.07' },
  { name: 'Пакет вакуумный (Томаты)', norm: '12.07' },
  { name: 'Пакет вакуумный (Лук)', norm: '32' },
  { name: 'Этикетка 56*60 (Салат Айсберг)', norm: '11.19' },
  { name: 'Этикетка 56*60 (Томаты)', norm: '11.19' },
  { name: 'Этикетка 56*60 (Лук)', norm: '30.5' },
  { name: 'Коробка из гофрокартона (Салат Айсберг, Томаты, Лук)', norm: '5.56' },
]

export interface DayReport {
  matrix: Record<string, Record<string, number>>
  outputs: Record<string, Partial<Record<OutputFieldKey, number>>>
  balances: Record<string, Record<string, number>>
  updatedAt?: string
  updatedBy?: string
  isAutoGenerated?: boolean
  isUnfilled?: boolean
  status?: 'completed' | 'unfilled'
}

export const emptyDayReport = (): DayReport => ({ matrix: {}, outputs: {}, balances: {} })

export const hasReportData = (r: DayReport | null | undefined) =>
  !!r &&
  !r.isUnfilled &&
  r.status !== 'unfilled' &&
  (Object.keys(r.matrix || {}).length > 0 ||
    Object.keys(r.outputs || {}).length > 0 ||
    Object.keys(r.balances || {}).length > 0)

/** Keep only template keys with explicitly supplied finite numbers, including real zeros. */
export function sanitizeDayReport(input: any): DayReport {
  const out = emptyDayReport()
  const src = input || {}
  const suppliedNumber = (value: unknown): number | null => {
    if (typeof value !== 'number' && typeof value !== 'string') return null
    if (typeof value === 'string' && !value.trim()) return null
    const number = Number(value)
    return Number.isFinite(number) ? number : null
  }

  for (const row of RAW_ROWS) {
    for (const col of MATRIX_COLS) {
      const v = suppliedNumber(src.matrix?.[row]?.[col.key])
      if (v !== null) {
        out.matrix[row] = out.matrix[row] || {}
        out.matrix[row][col.key] = v
      }
    }
  }

  for (const name of OUTPUT_ROWS) {
    for (const f of OUTPUT_FIELDS) {
      const v = suppliedNumber(src.outputs?.[name]?.[f.key])
      if (v !== null) {
        out.outputs[name] = out.outputs[name] || {}
        out.outputs[name][f.key] = v
      }
    }
  }

  for (const row of BALANCE_ROWS) {
    for (const col of BALANCE_COLS) {
      const v = suppliedNumber(src.balances?.[row.key]?.[col.key])
      if (v !== null) {
        out.balances[row.key] = out.balances[row.key] || {}
        out.balances[row.key][col.key] = v
      }
    }
  }

  out.updatedAt = src.updatedAt
  out.updatedBy = src.updatedBy
  out.isAutoGenerated = Boolean(src.isAutoGenerated)
  out.isUnfilled = Boolean(src.isUnfilled || src.status === 'unfilled')
  out.status = src.status || (out.isUnfilled ? 'unfilled' : 'completed')

  return out
}

/** Read the clean daily report out of a ShopExpense record. */
export function getDayReport(rec: { balances?: any } | null | undefined): DayReport | null {
  const r = (rec?.balances as any)?.report
  if (!r || typeof r !== 'object') return null
  const clean = sanitizeDayReport(r)
  clean.updatedAt = r.updatedAt
  clean.updatedBy = r.updatedBy
  clean.isAutoGenerated = Boolean(r.isAutoGenerated)
  clean.isUnfilled = Boolean(r.isUnfilled || r.status === 'unfilled')
  clean.status = r.status || (clean.isUnfilled ? 'unfilled' : 'completed')
  return clean
}

export interface AutoDayReportResult {
  report: DayReport
  hasData: boolean
  status: 'completed' | 'unfilled'
  arrivalsCount: number
  totalArrivalKg: number
  totalExpenseKg: number
  totalOutputKg: number
  summary: {
    iceberg: { arrival: number; expense: number; output: number }
    tomato: { arrival: number; expense: number; output: number }
    onion: { arrival: number; expense: number; output: number }
    cabbage: { arrival: number; expense: number; output: number }
    carrot: { arrival: number; expense: number; output: number }
    lemon: { arrival: number; expense: number; output: number }
    cucumber?: { arrival: number; expense: number; output: number }
    lolloRosso?: { arrival: number; expense: number; output: number }
    rukkola?: { arrival: number; expense: number; output: number }
    spinach?: { arrival: number; expense: number; output: number }
    mint?: { arrival: number; expense: number; output: number }
    celery?: { arrival: number; expense: number; output: number }
  }
}

export function autoBuildDayReport(
  date: string,
  arrivalsList: any[],
  expenseRecord: { materials?: any; matrix?: any; outputs?: any; balances?: any } | null | undefined,
  prevEnd?: Record<string, number> | null
): AutoDayReportResult {
  // Rejected (Брак) arrivals never entered the workshop stock, so they are not kirim
  const dayArrivals = (arrivalsList || []).filter(
    (a) => a.date === date && !String(a.finalDecision || '').toLowerCase().includes('брак')
  )
  const materials = (expenseRecord?.materials || {}) as Record<string, any>
  const outputs = (expenseRecord?.outputs || {}) as Record<string, any>
  const existingMatrix = (expenseRecord?.matrix || {}) as Record<string, any>

  const getSyryeArrivalSum = (syryeKey: string) => {
    return dayArrivals
      .filter((a) => matchSyrye12Key(a.nomenclature) === syryeKey)
      .reduce((sum, a) => sum + toNum(a.quantity), 0)
  }

  const getArrivalSum = (keywords: string[]) => {
    return dayArrivals
      .filter((a) => {
        const nom = String(a.nomenclature || '').toLowerCase()
        return keywords.some((kw) => nom.includes(kw.toLowerCase()))
      })
      .reduce((sum, a) => sum + toNum(a.quantity), 0)
  }

  const getExpenseSum = (aliases: string[]) => {
    const normAliases = aliases.map(normKey)
    let total = 0
    for (const [k, v] of Object.entries(materials)) {
      if (normAliases.includes(normKey(k))) {
        total += toNum(v)
      }
    }
    return total
  }

  const icebergArr = getSyryeArrivalSum('iceberg')
  const tomatoArr = getSyryeArrivalSum('tomato')
  const onionArr = getSyryeArrivalSum('onion')
  const cabbageArr = getSyryeArrivalSum('cabbage')
  const carrotArr = getSyryeArrivalSum('carrot')
  const lemonArr = getSyryeArrivalSum('lemon')
  const cucumberArr = getSyryeArrivalSum('cucumber')
  const lolloRossoArr = getSyryeArrivalSum('lolloRosso')
  const rukkolaArr = getSyryeArrivalSum('rukkola')
  const spinachArr = getSyryeArrivalSum('spinach')
  const mintArr = getSyryeArrivalSum('mint')
  const celeryArr = getSyryeArrivalSum('celery')
  const bagArr = getArrivalSum(['пакет'])
  const boxArr = getArrivalSum(['коробк', 'каробк', 'karobka'])
  const labelArr = getArrivalSum(['этикетк'])

  const icebergExp = getExpenseSum(['Айсберг', 'Салат Айсберг', 'Айзберг', 'Салат Айзберг', 'Aysberg', 'Ayzberg', 'Salat Aysberg'])
  const icebergLeafExp = getExpenseSum(['Айсберг (листовой)', 'Листовой айсберг'])
  const tomatoExp = getExpenseSum(['ТОМАТЫ', 'Томаты'])
  const onionExp = getExpenseSum(['Лук', 'Лук салатный белый'])
  const cabbageExp = getExpenseSum(['Капуста', 'Капуста белокочанная'])
  const carrotExp = getExpenseSum(['Морковь'])
  const lemonExp = getExpenseSum(['Лимон', 'Лимоны'])
  const cucumberExp = getExpenseSum(['Огурцы свежие', 'Огурцы', 'Огурец'])
  const lolloRossoExp = getExpenseSum(['Lollo Rosso', 'Лолло Россо'])
  const rukkolaExp = getExpenseSum(['Руккола', 'Рукола'])
  const spinachExp = getExpenseSum(['Шпинат'])
  const mintExp = getExpenseSum(['Мята'])
  const celeryExp = getExpenseSum(['Сельдерей'])
  const sesExp = getExpenseSum(['СЕС', 'СЭС', 'SES'])
  const kitchenExp = getExpenseSum(['КУХНЯ', 'Кухня', 'Ошхона'])
  const bagExp = getExpenseSum(['Пакет'])
  const boxExp = getExpenseSum(['Коробки'])

  const report: DayReport = {
    matrix: {},
    outputs: {},
    balances: {
      start: {},
      income: {},
      expense: {},
      end: {}
    }
  }

  // 1. Table 1 Matrix: Приход в цех
  if (icebergArr) report.matrix['Салат Айсберг'] = { 'Приход в цех': icebergArr }
  if (tomatoArr) report.matrix['Томаты'] = { 'Приход в цех': tomatoArr }
  if (onionArr) report.matrix['Лук салатный белый'] = { 'Приход в цех': onionArr }
  if (cabbageArr || carrotArr) report.matrix['Капуста/Морковь'] = { 'Приход в цех': Math.round((cabbageArr + carrotArr) * 1000) / 1000 }
  if (lemonArr) report.matrix['Лимон'] = { 'Приход в цех': lemonArr }
  if (bagArr) report.matrix['Пакет вакуумный 30*35'] = { 'Приход в цех': bagArr }
  if (boxArr) report.matrix['Коробка из гофрокартона'] = { 'Приход в цех': boxArr }
  if (labelArr) report.matrix['Этикетка 56*60'] = { 'Приход в цех': labelArr }

  // 1b. Table 1 Matrix: Расход
  const mapMatrixCell = (row: string, col: string, val: number) => {
    if (!val) return
    report.matrix[row] = report.matrix[row] || {}
    report.matrix[row][col] = val
  }

  let hasExistingMatrix = false
  for (const r of RAW_ROWS) {
    if (existingMatrix[r]) {
      for (const c of MATRIX_COLS) {
        if (c.key === 'Приход в цех') continue
        const v = toNum(existingMatrix[r]?.[c.key])
        if (v > 0) {
          mapMatrixCell(r, c.key, v)
          hasExistingMatrix = true
        }
      }
    }
  }

  if (!hasExistingMatrix) {
    if (icebergExp) mapMatrixCell('Салат Айсберг', 'Салат Айсберг нарезанный', icebergExp)
    if (tomatoExp) mapMatrixCell('Томаты', 'Томаты целые', tomatoExp)
    if (onionExp) mapMatrixCell('Лук салатный белый', 'Лук салатный белый нарезанный', onionExp)
    if (cabbageExp) mapMatrixCell('Капуста/Морковь', 'Капуста', cabbageExp)
    if (carrotExp) mapMatrixCell('Капуста/Морковь', 'Морковь', carrotExp)
    if (sesExp) mapMatrixCell('Лимон', 'СЭС', sesExp)
    if (kitchenExp) mapMatrixCell('Лимон', 'КУХНЯ', kitchenExp)
  }

  // 2. Table 2: Outputs (Выход ГП КФС)
  let totalOutputKg = 0
  for (const r of OUTPUT_ROWS) {
    const match = outputs[r] || outputs[normKey(r)]
    let rowData: Partial<Record<OutputFieldKey, number>> = {}
    if (typeof match === 'object' && match !== null) {
      for (const f of OUTPUT_FIELDS) {
        const v = toNum(match[f.key])
        if (v > 0) rowData[f.key] = v
      }
    } else if (typeof match === 'number' && match > 0) {
      rowData.kg = match
    } else {
      for (const gf of GP_FIELDS) {
        if (gf.aliases.some((a) => normKey(a) === normKey(r))) {
          const aliasHit = outputs[gf.field] || outputs[gf.label]
          if (typeof aliasHit === 'object' && aliasHit !== null) {
            for (const f of OUTPUT_FIELDS) {
              const v = toNum(aliasHit[f.key])
              if (v > 0) rowData[f.key] = v
            }
          } else if (typeof aliasHit === 'number' && aliasHit > 0) {
            rowData.kg = aliasHit
          }
        }
      }
    }
    if (Object.keys(rowData).length > 0) {
      report.outputs[r] = rowData
      totalOutputKg += toNum(rowData.kg)
    }
  }

  // 3. Table 4: Balances (Остатки)
  const round2 = (n: number) => {
    const r = Math.round(n * 100) / 100
    return Math.abs(r) < 0.01 ? 0 : r
  }

  const totalIcebergExp = round2(icebergExp + icebergLeafExp)

  // Confirmation chain (chainControl.ts): the kitchen's documents name the material, so each stock is
  // reduced by its own amount; only the hand-typed rest of «КУХНЯ» stays on the lemon line as before
  const chain = (expenseRecord?.balances as any)?.chain as { fields?: string[]; kitchen?: Record<string, number> } | undefined
  const chainKitchen = (field: string) => toNum(chain?.kitchen?.[field])
  const chainKitchenKg = Object.values(chain?.kitchen || {}).reduce((n, v) => n + toNum(v), 0)
  const otherKitchenExp = Math.max(0, kitchenExp - chainKitchenKg)
  const balanceKeyOf = (field: string) => (field === 'tomatoes' ? 'tomato' : field)
  const fromDocuments = new Set((chain?.fields || []).map(balanceKeyOf))

  const balanceMap: Record<string, { arr: number; exp: number }> = {
    iceberg: { arr: round2(icebergArr), exp: totalIcebergExp },
    tomato: { arr: round2(tomatoArr), exp: round2(tomatoExp) },
    onion: { arr: round2(onionArr), exp: round2(onionExp) },
    cabbage: { arr: round2(cabbageArr), exp: round2(cabbageExp) },
    carrot: { arr: round2(carrotArr), exp: round2(carrotExp) },
    lemon: { arr: round2(lemonArr), exp: round2(lemonExp + sesExp + otherKitchenExp) },
    cucumber: { arr: round2(cucumberArr), exp: round2(cucumberExp) },
    lolloRosso: { arr: round2(lolloRossoArr), exp: round2(lolloRossoExp) },
    rukkola: { arr: round2(rukkolaArr), exp: round2(rukkolaExp) },
    spinach: { arr: round2(spinachArr), exp: round2(spinachExp) },
    mint: { arr: round2(mintArr), exp: round2(mintExp) },
    celery: { arr: round2(celeryArr), exp: round2(celeryExp) },
  }
  for (const field of Object.keys(chain?.kitchen || {})) {
    const b = balanceMap[balanceKeyOf(field)]
    if (b) b.exp = round2(b.exp + chainKitchen(field))
  }

  const existingBalances = (expenseRecord?.balances as any)?.report?.balances || (expenseRecord?.balances as any) || {}

  for (const col of BALANCE_COLS) {
    // Opening = previous day's closing (a real 0 is kept). Income/expense come from today's
    // kirim/chiqim; imported legacy balances are used only when there is no source entry.
    const prevKnown = prevEnd != null && prevEnd[col.key] != null
    const s = round2(toNum(prevKnown ? prevEnd![col.key] : existingBalances?.start?.[col.key]))
    const i = round2(balanceMap[col.key]?.arr || toNum(existingBalances?.income?.[col.key]))
    // a material counted from documents has no other source: its 0 is a real 0 (a cancelled issue)
    const e = fromDocuments.has(col.key) ? balanceMap[col.key].exp : round2(balanceMap[col.key]?.exp || toNum(existingBalances?.expense?.[col.key]))
    if (s > 0 || prevKnown) report.balances.start[col.key] = s
    if (i > 0) report.balances.income[col.key] = i
    if (e > 0) report.balances.expense[col.key] = e
    if (s > 0 || i > 0 || e > 0 || prevKnown) {
      report.balances.end[col.key] = Math.max(0, round2(s + i - e))
    }
  }

  const totalArrivalKg = round2(icebergArr + tomatoArr + onionArr + cabbageArr + carrotArr + lemonArr + cucumberArr + lolloRossoArr + rukkolaArr + spinachArr + mintArr + celeryArr)
  const totalExpenseKg = round2(totalIcebergExp + tomatoExp + onionExp + cabbageExp + carrotExp + lemonExp + cucumberExp + lolloRossoExp + rukkolaExp + spinachExp + mintExp + celeryExp + sesExp + kitchenExp)

  const hasData = dayArrivals.length > 0 || totalArrivalKg > 0 || totalExpenseKg > 0 || totalOutputKg > 0 || Object.keys(report.balances.end).length > 0

  return {
    report: sanitizeDayReport(report),
    hasData,
    status: hasData ? 'completed' : 'unfilled',
    arrivalsCount: dayArrivals.length,
    totalArrivalKg,
    totalExpenseKg,
    totalOutputKg: round2(totalOutputKg),
    summary: {
      iceberg: { arrival: round2(icebergArr), expense: balanceMap.iceberg.exp, output: toNum(report.outputs['Салат Айсберг нарезанный']?.kg) },
      tomato: { arrival: round2(tomatoArr), expense: balanceMap.tomato.exp, output: toNum(report.outputs['Томаты целые']?.kg) },
      onion: { arrival: round2(onionArr), expense: balanceMap.onion.exp, output: toNum(report.outputs['Лук салатный белый нарезанный']?.kg) },
      cabbage: { arrival: round2(cabbageArr), expense: balanceMap.cabbage.exp, output: toNum(report.outputs['Коул Слоу']?.kg) },
      carrot: { arrival: round2(carrotArr), expense: balanceMap.carrot.exp, output: toNum(report.outputs['Коул Слоу']?.kg) },
      lemon: { arrival: round2(lemonArr), expense: balanceMap.lemon.exp, output: toNum(report.outputs['Лимон']?.kg) },
      cucumber: { arrival: round2(cucumberArr), expense: balanceMap.cucumber.exp, output: toNum(report.outputs['Огурцы свежие']?.kg) },
      lolloRosso: { arrival: round2(lolloRossoArr), expense: balanceMap.lolloRosso.exp, output: toNum(report.outputs['Lollo Rosso']?.kg) },
      rukkola: { arrival: round2(rukkolaArr), expense: balanceMap.rukkola.exp, output: toNum(report.outputs['Руккола']?.kg) },
      spinach: { arrival: round2(spinachArr), expense: balanceMap.spinach.exp, output: toNum(report.outputs['Шпинат']?.kg) },
      mint: { arrival: round2(mintArr), expense: balanceMap.mint.exp, output: toNum(report.outputs['Мята']?.kg) },
      celery: { arrival: round2(celeryArr), expense: balanceMap.celery.exp, output: toNum(report.outputs['Сельдерей']?.kg) },
    }
  }
}

export interface PercentResult {
  name: string
  norm: string
  values: (number | null)[] // per PERCENT_COLS
}

export function computePercents(report: DayReport): PercentResult[] {
  return PERCENT_ROWS.map((def) => {
    const values: (number | null)[] = PERCENT_COLS.map(() => null)
    if (def.col !== undefined && def.raw) {
      const raw = def.raw.reduce((s, [r, c]) => s + toNum(report.matrix?.[r]?.[c]), 0)
      const finished = toNum(report.outputs?.[PERCENT_COLS[def.col]]?.kg)
      if (raw > 0 && finished > 0) {
        values[def.col] = Math.round(((raw - finished) / raw) * 1000) / 10
      }
    }
    return { name: def.name, norm: def.norm, values }
  })
}

const RAW_OUTPUT_MIRROR_TARGETS: Array<{ rawPattern: RegExp; finishedPatterns: RegExp[] }> = [
  { rawPattern: /^(?:томаты?|помидоры?)$/i, finishedPatterns: [/томаты?\s*целые/i, /butun\s*pomidor/i] },
  { rawPattern: /^лук(?:\s*салатный\s*белый)?$/i, finishedPatterns: [/лук.*нарезан/i, /kesilgan.*piyoz/i] },
  { rawPattern: /^(?:айсберг|айзберг|салат\s*айсберг)$/i, finishedPatterns: [/айсберг.*(?:листов|нарезан)/i, /(?:bargli|kesilgan).*aysberg/i] },
]

/**
 * Keys of a flat ShopExpense.outputs map that only mirror another line: the raw-material summary row
 * ("ТОМАТЫ": 2578) written next to the finished-good row with the same weight ("Томаты целые": 2578 kg,
 * 430 boxes). Counting both doubles the day's output. A mirror row carries no packaging data.
 */
export function mirroredRawOutputKeys(outputs: Record<string, any> | null | undefined): Set<string> {
  const mirrored = new Set<string>()
  if (!outputs || typeof outputs !== 'object') return mirrored
  const entries = Object.entries(outputs).map(([key, val]: [string, any]) => ({
    key: key.trim(),
    rawKey: key,
    kg: typeof val === 'object' && val !== null ? toNum(val.kg ?? val.val) : toNum(val),
    packaging: typeof val === 'object' && val !== null ? toNum(val.korobki) + toNum(val.upakovki) + toNum(val.ses) : 0,
  }))
  for (const entry of entries) {
    if (entry.kg <= 0 || entry.packaging !== 0) continue
    const rule = RAW_OUTPUT_MIRROR_TARGETS.find((r) => r.rawPattern.test(entry.key))
    if (!rule) continue
    const duplicated = entries.some(
      (other) => other.key !== entry.key && rule.finishedPatterns.some((fp) => fp.test(other.key)) && Math.abs(other.kg - entry.kg) <= 0.05
    )
    if (duplicated) mirrored.add(entry.rawKey)
  }
  return mirrored
}

/**
 * Extracts verified, non-duplicated finished-good outputs for a ShopExpense record.
 * Prefers the edited daily report outputs (`balances.report.outputs`) when populated,
 * and otherwise strips raw-material alias mirror keys from flat `exp.outputs`
 * when the matching finished-good line is present with equal weight.
 */
export function extractCleanDailyOutputs(exp: any): Record<string, { kg: number; korobki: number; upakovki: number }> {
  const reportOutputs = exp?.balances?.report?.outputs
  const reportHasValues =
    reportOutputs &&
    typeof reportOutputs === 'object' &&
    Object.values(reportOutputs).some((v: any) => {
      const kg = typeof v === 'object' && v !== null ? toNum(v.kg ?? v.val) : toNum(v)
      const box = typeof v === 'object' && v !== null ? toNum(v.korobki) : 0
      return kg > 0 || box > 0
    })

  const rawSource = reportHasValues ? reportOutputs : exp?.outputs
  if (!rawSource || typeof rawSource !== 'object') return {}

  const entries = Object.entries(rawSource).map(([key, val]: [string, any]) => {
    const kg = typeof val === 'object' && val !== null ? toNum(val.kg ?? val.val) : toNum(val)
    const korobki = typeof val === 'object' && val !== null ? toNum(val.korobki) : 0
    const upakovki = typeof val === 'object' && val !== null ? toNum(val.upakovki) : 0
    const ses = typeof val === 'object' && val !== null ? toNum(val.ses) : 0
    return { key: key.trim(), kg, korobki, upakovki, ses }
  })

  const result: Record<string, { kg: number; korobki: number; upakovki: number }> = {}
  for (const entry of entries) {
    if (entry.kg <= 0 && entry.korobki <= 0) continue
    if (!reportHasValues && entry.korobki === 0 && entry.upakovki === 0 && entry.ses === 0) {
      const mirrorRule = RAW_OUTPUT_MIRROR_TARGETS.find((r) => r.rawPattern.test(entry.key))
      if (mirrorRule) {
        const hasFinishedDuplicate = entries.some(
          (other) =>
            other.key !== entry.key &&
            mirrorRule.finishedPatterns.some((fp) => fp.test(other.key)) &&
            Math.abs(other.kg - entry.kg) <= 0.05
        )
        if (hasFinishedDuplicate) continue
      }
    }
    result[entry.key] = { kg: entry.kg, korobki: entry.korobki, upakovki: entry.upakovki }
  }
  return result
}

// ---------------------------------------------------------------------------------------------------
// Daily brak ("% Брака" of the production report workbook):
//   brak = raw material used − finished product, per product group and per day; % = brak / raw.
// The workbook's own pivot reproduces this exactly (e.g. 10.11.2026 tomatoes: 1 − 2447 / 2939.6 = 16.8%).
// ---------------------------------------------------------------------------------------------------
export interface BrakGroup {
  id: string
  name: string
  /** allowed brak, % of raw (workbook "норма"); informational */
  norm: string
  /** daily-report matrix cells [row, column] whose sum is the raw material used */
  raw: [string, string][]
  /** key of the finished product in the day's outputs */
  output: string
  /** flat import (no daily block): raw material / finished product keys */
  flatRaw: RegExp
  flatOut: RegExp
}

export const BRAK_GROUPS: BrakGroup[] = [
  { id: 'iceberg', name: 'Салат Айсберг', norm: '25-35', raw: [['Салат Айсберг', 'Салат Айсберг нарезанный']], output: 'Салат Айсберг нарезанный', flatRaw: /^(салат\s*)?ай[сз]берг(?!.*листов)/i, flatOut: /^(салат\s*)?ай[сз]берг(?!.*листов)/i },
  { id: 'tomato', name: 'Томаты', norm: '15', raw: [['Томаты', 'Томаты целые']], output: 'Томаты целые', flatRaw: /^(томат|помидор)/i, flatOut: /^(томат|помидор)/i },
  { id: 'onion', name: 'Лук салатный белый', norm: '20-25', raw: [['Лук салатный белый', 'Лук салатный белый нарезанный']], output: 'Лук салатный белый нарезанный', flatRaw: /^лук/i, flatOut: /^лук/i },
  { id: 'koul', name: 'Коул Слоу (капуста/морковь)', norm: '', raw: [['Капуста/Морковь', 'Капуста'], ['Капуста/Морковь', 'Морковь']], output: 'Коул Слоу', flatRaw: /^(капуст|морков)/i, flatOut: /^(коул|капуст)/i },
  { id: 'lemon', name: 'Лимон', norm: '', raw: [['Лимон', 'Лимон']], output: 'Лимон', flatRaw: /^лимон/i, flatOut: /^лимон/i },
  { id: 'cucumber', name: 'Огурцы свежие', norm: '', raw: [['Огурцы свежие', 'Огурцы свежие']], output: 'Огурцы свежие', flatRaw: /^огур/i, flatOut: /^огур/i },
  { id: 'mix', name: 'Микс салат', norm: '', raw: [['Микс салат', 'Lollo Rosso'], ['Микс салат', 'Руккола'], ['Микс салат', 'Шпинат']], output: 'Микс салат', flatRaw: /^(lollo|лолло|руккол|шпинат)/i, flatOut: /^микс/i },
  { id: 'celery', name: 'Сельдерей', norm: '', raw: [['Сельдерей', 'Сельдерей']], output: 'Сельдерей', flatRaw: /^сельдер/i, flatOut: /^сельдер/i },
  { id: 'leaf', name: 'Айсберг (листовой)', norm: '', raw: [['Айсберг (листовой)', 'Айсберг (листовой)']], output: 'Айсберг (листовой)', flatRaw: /листов/i, flatOut: /листов/i },
  { id: 'mint', name: 'Мята', norm: '', raw: [['Мята', 'Мята']], output: 'Мята', flatRaw: /^мят/i, flatOut: /^мят/i },
]

export interface DailyBrakItem {
  id: string
  name: string
  norm: string
  rawKg: number
  outputKg: number
  brakKg: number
  /** brak / raw, % (1 decimal) */
  brakPercent: number
  source: 'MATRIX' | 'FLAT'
}

const brakNum = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}
const brakOut = (v: unknown): number => (v && typeof v === 'object' ? brakNum((v as any).kg ?? (v as any).val) : brakNum(v))

/**
 * Brak of one production day per product group. A group is reported only when both the raw material and
 * the finished product are recorded (a missing output is not evidence that everything became brak) and
 * the finished weight is below the raw weight.
 */
export interface DailyGroupTotal {
  id: string
  name: string
  /** raw material used (0 = not recorded) */
  rawKg: number
  /** finished product made (0 = not recorded) */
  outputKg: number
  source: 'MATRIX' | 'FLAT'
}

/**
 * Raw used and finished product made per product group on one production day, every group with either
 * recorded (the finished output counts even on a day whose brak cannot be measured).
 */
export function computeDailyGroupTotals(day: {
  matrix?: Record<string, Record<string, unknown>> | null
  outputs?: Record<string, unknown> | null
  materials?: Record<string, unknown> | null
}): DailyGroupTotal[] {
  const matrix = day.matrix || {}
  const outputs = day.outputs || {}
  const materials = day.materials || {}
  const items: DailyGroupTotal[] = []
  for (const g of BRAK_GROUPS) {
    let raw = g.raw.reduce((s, [row, col]) => s + brakNum(matrix[row]?.[col]), 0)
    let output = brakOut(outputs[g.output])
    let source: 'MATRIX' | 'FLAT' = 'MATRIX'
    if (raw <= 0 || output <= 0) {
      // flat import: daily totals by name (no per-cell matrix)
      const flatRaw = Object.entries(materials)
        .filter(([k]) => g.flatRaw.test(k.trim()) && !/брак/i.test(k))
        .reduce((s, [, v]) => s + brakNum(v), 0)
      const flatOut = Object.entries(outputs).find(([k, v]) => g.flatOut.test(k.trim()) && brakOut(v) > 0)
      if (raw <= 0 && flatRaw > 0) { raw = flatRaw; source = 'FLAT' }
      if (output <= 0 && flatOut) { output = brakOut(flatOut[1]); source = 'FLAT' }
    }
    if (raw <= 0 && output <= 0) continue
    items.push({ id: g.id, name: g.name, rawKg: Math.round(raw * 100) / 100, outputKg: Math.round(output * 100) / 100, source })
  }
  return items
}

export function computeDailyBrak(day: {
  matrix?: Record<string, Record<string, unknown>> | null
  outputs?: Record<string, unknown> | null
  materials?: Record<string, unknown> | null
}): DailyBrakItem[] {
  const norms = new Map(BRAK_GROUPS.map((g) => [g.id, g.norm]))
  const items: DailyBrakItem[] = []
  for (const t of computeDailyGroupTotals(day)) {
    const raw = t.rawKg
    const output = t.outputKg
    if (raw <= 0 || output <= 0 || output >= raw) continue
    const brakKg = Math.round((raw - output) * 100) / 100
    items.push({ id: t.id, name: t.name, norm: norms.get(t.id) || '', rawKg: raw, outputKg: output, brakKg, brakPercent: Math.round((brakKg / raw) * 1000) / 10, source: t.source })
  }
  return items
}
