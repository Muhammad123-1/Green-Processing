/**
 * Daily shift checklist (production): 14 control points + packing per product.
 * The day's real journals (disinfection, packing/weight, calibration, process temperature, raw storage)
 * fill the readings; each point's status is suggested from the readings vs the norm and the journal's own
 * flags, and the inspector confirms it. Nothing is pre-filled with a made-up value: an empty reading stays
 * empty and an unchecked point stays unchecked (null), never a silent "OK".
 * Pure functions (browser + server, tested).
 */
import { planGroupOf } from './dailyPlan'

export type Status = boolean | null
export type Lang = 'uz' | 'ru'
type T = { uz: string; ru: string }

export interface Reading {
  key: string
  /** slot time (HH:MM) or a short label */
  label: string
  unit: string
  min?: number
  max?: number
}

export type JournalSource = 'rawTemp' | 'calibration' | 'disinfectionTemp' | 'disinfectionPpm' | 'fsscWeight' | 'fsscSeal' | 'fsscMetal' | 'processGp'

export interface ControlPoint {
  n: number
  okKey: string
  discKey: string
  actKey: string
  title: T
  norm: T
  freq: T
  kind: 'OPRP' | 'CCP-1' | 'CCP-2' | 'CCP-3'
  readings?: Reading[]
  /** ticks that must all be done for the point to pass (metal test pieces, hygiene) */
  checks?: { key: string; label: T }[]
  source?: JournalSource
}

const SLOTS6 = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00']

export const CONTROL_POINTS: ControlPoint[] = [
  {
    n: 1, okKey: 'rawMaterialOk', discKey: 'rawMaterialDisc', actKey: 'rawMaterialAct', kind: 'OPRP', source: 'rawTemp',
    title: { uz: 'Xomashyo saqlash harorati', ru: 'Температура хранения сырья' },
    norm: { uz: '+1…+5 °C', ru: '+1…+5 °C' }, freq: { uz: '08:00, 14:00', ru: '08:00, 14:00' },
    readings: [
      { key: 'rawMaterialTemp1', label: '08:00', unit: '°C', min: 1, max: 5 },
      { key: 'rawMaterialTemp2', label: '14:00', unit: '°C', min: 1, max: 5 },
      { key: 'rawMaterialTemp3', label: '+', unit: '°C', min: 1, max: 5 },
    ],
  },
  {
    n: 2, okKey: 'cleaningOk', discKey: 'cleaningDisc', actKey: 'cleaningAct', kind: 'OPRP',
    title: { uz: 'Tozalash (iflos zona)', ru: 'Очистка (грязная зона)' },
    norm: { uz: 'Chirigan va yot narsalarsiz', ru: 'Без гнили и посторонних примесей' }, freq: { uz: 'Doimiy', ru: 'Постоянно' },
  },
  {
    n: 3, okKey: 'cuttingOk', discKey: 'cuttingDisc', actKey: 'cuttingAct', kind: 'OPRP', source: 'calibration',
    title: { uz: "To'g'rash kalibri", ru: 'Калибр нарезки' },
    norm: { uz: "Spetsifikatsiya bo'yicha", ru: 'По спецификации' }, freq: { uz: 'Har soat', ru: 'Каждый час' },
    readings: [{ key: 'cuttingSize', label: '', unit: 'mm' }],
  },
  {
    n: 4, okKey: 'dezTempOk', discKey: 'dezTempDisc', actKey: 'dezTempAct', kind: 'CCP-2', source: 'disinfectionTemp',
    title: { uz: 'Dezinfeksiya eritmasi harorati', ru: 'Температура дезраствора' },
    norm: { uz: '+2…+6 °C', ru: '+2…+6 °C' }, freq: { uz: 'Har 2 soat', ru: 'Каждые 2 часа' },
    readings: SLOTS6.map((label, i) => ({ key: `dezTemp${i + 1}`, label, unit: '°C', min: 2, max: 6 })),
  },
  {
    n: 5, okKey: 'dezChlorineOk', discKey: 'dezChlorineDisc', actKey: 'dezChlorineAct', kind: 'CCP-1', source: 'disinfectionPpm',
    title: { uz: 'Faol xlor', ru: 'Активный хлор' },
    norm: { uz: '50…100 ppm', ru: '50…100 ppm' }, freq: { uz: 'Har 2 soat', ru: 'Каждые 2 часа' },
    readings: SLOTS6.map((label, i) => ({ key: `dezChlorine${i + 1}`, label, unit: 'ppm', min: 50, max: 100 })),
  },
  {
    n: 6, okKey: 'preservativeOk', discKey: 'preservativeDisc', actKey: 'preservativeAct', kind: 'OPRP',
    title: { uz: 'Konservant (koul-slou)', ru: 'Консервант (коул-слоу)' },
    norm: { uz: '≤ 1 g/kg', ru: '≤ 1 г/кг' }, freq: { uz: 'Har eritmada', ru: 'Каждый раствор' },
    readings: [{ key: 'preservative', label: '', unit: 'g/kg', max: 1 }],
  },
  {
    n: 7, okKey: 'residualChlorineOk', discKey: 'residualChlorineDisc', actKey: 'residualChlorineAct', kind: 'OPRP',
    title: { uz: 'Qoldiq xlor', ru: 'Остаточный хлор' },
    norm: { uz: '0 mg/l', ru: '0 мг/л' }, freq: { uz: 'Chayishdan keyin', ru: 'После ополаскивания' },
  },
  {
    n: 8, okKey: 'dryingOk', discKey: 'dryingDisc', actKey: 'dryingAct', kind: 'OPRP',
    title: { uz: 'Sentrifuga', ru: 'Центрифуга' },
    norm: { uz: '30 s, 950 ayl/daq, salfetka quruq', ru: '30 с, 950 об/мин, салфетка сухая' }, freq: { uz: 'Har soat', ru: 'Каждый час' },
  },
  {
    n: 9, okKey: 'inspectionOk', discKey: 'inspectionDisc', actKey: 'inspectionAct', kind: 'OPRP',
    title: { uz: 'Vizual nazorat', ru: 'Визуальный контроль' },
    norm: { uz: 'Yot narsalarsiz', ru: 'Без посторонних примесей' }, freq: { uz: 'Doimiy', ru: 'Постоянно' },
  },
  {
    n: 10, okKey: 'weightOk', discKey: 'weightDisc', actKey: 'weightAct', kind: 'OPRP', source: 'fsscWeight',
    title: { uz: 'Vazn nazorati', ru: 'Контроль веса' },
    norm: { uz: '1 kg ±10 g · 500 g ±7,5 g · limon 2 dona', ru: '1 кг ±10 г · 500 г ±7,5 г · лимон 2 шт' }, freq: { uz: 'Har 5-paket', ru: 'Каждый 5-й пакет' },
    readings: [
      { key: 'weight1kg', label: '1 kg', unit: 'g', min: 990, max: 1010 },
      { key: 'weight500g', label: '500 g', unit: 'g', min: 492.5, max: 507.5 },
      { key: 'weightLemon', label: 'Limon', unit: 'dona', min: 2, max: 2 },
    ],
  },
  {
    n: 11, okKey: 'sealingStatusOk', discKey: 'sealingDisc', actKey: 'sealingAct', kind: 'OPRP', source: 'fsscSeal',
    title: { uz: 'Germetiklik', ru: 'Герметичность' },
    norm: { uz: 'Chok tekis va mustahkam', ru: 'Шов ровный и прочный' }, freq: { uz: 'Doimiy', ru: 'Постоянно' },
  },
  {
    n: 12, okKey: 'metalOk', discKey: 'metalDisc', actKey: 'metalAct', kind: 'CCP-3', source: 'fsscMetal',
    title: { uz: 'Metallodetektor', ru: 'Металлодетектор' },
    norm: { uz: 'Fe 2,0 · Non-Fe 3,0 · SS 3,0 mm', ru: 'Fe 2,0 · Non-Fe 3,0 · SS 3,0 мм' }, freq: { uz: 'Har 2 soat', ru: 'Каждые 2 часа' },
    checks: [
      { key: 'metalFe', label: { uz: 'Fe', ru: 'Fe' } },
      { key: 'metalNonFe', label: { uz: 'Non-Fe', ru: 'Non-Fe' } },
      { key: 'metalSs', label: { uz: 'SS', ru: 'SS' } },
    ],
  },
  {
    n: 13, okKey: 'fgStoreOk', discKey: 'fgStoreDisc', actKey: 'fgStoreAct', kind: 'OPRP', source: 'processGp',
    title: { uz: 'Tayyor mahsulot harorati', ru: 'Температура готовой продукции' },
    norm: { uz: '+1…+5 °C', ru: '+1…+5 °C' }, freq: { uz: 'Ertalab, kechqurun', ru: 'Утром, вечером' },
    readings: [
      { key: 'fgStoreTemp', label: 'ertalab', unit: '°C', min: 1, max: 5 },
      { key: 'fgStoreTemp2', label: 'kechqurun', unit: '°C', min: 1, max: 5 },
    ],
  },
  {
    n: 14, okKey: 'hygieneOk', discKey: 'hygieneDisc', actKey: 'hygieneAct', kind: 'OPRP',
    title: { uz: 'Gigiyena', ru: 'Гигиена' },
    norm: { uz: 'Toza zona, maxsus kiyim, niqob, qo\'lqop', ru: 'Чистота, спецодежда, маска, перчатки' }, freq: { uz: 'Smena boshida', ru: 'В начале смены' },
    checks: [
      { key: 'hygieneClean', label: { uz: 'Tozalik', ru: 'Чистота' } },
      { key: 'hygieneGear', label: { uz: 'Maxsus kiyim', ru: 'Спецодежда' } },
    ],
  },
]

// ---------------------------------------------------------------------------
// Packing: specification per product (the factory's packing standard)
// ---------------------------------------------------------------------------

export interface PackSpec {
  id: string
  /** production plan group (ProductionPlanLine.groupId) */
  group: string
  name: T
  pack: T
  /** nominal pack weight in grams; null for piece-counted packs */
  nominalG: number | null
  toleranceG: number | null
  tolerance: T
}

export const PACK_SPECS: PackSpec[] = [
  { id: 'iceberg', group: 'iceberg', name: { uz: 'Aysberg', ru: 'Айсберг' }, pack: { uz: '1 kg × 6 = 6 kg', ru: '1 кг × 6 = 6 кг' }, nominalG: 1000, toleranceG: 10, tolerance: { uz: '990–1010 g', ru: '990–1010 г' } },
  { id: 'tomato', group: 'tomato', name: { uz: 'Tomat', ru: 'Томат' }, pack: { uz: '1 kg × 6 = 6 kg', ru: '1 кг × 6 = 6 кг' }, nominalG: 1000, toleranceG: 10, tolerance: { uz: '990–1010 g', ru: '990–1010 г' } },
  { id: 'coleslaw', group: 'koul', name: { uz: 'Koul-slou', ru: 'Коул-слоу' }, pack: { uz: '0,5 kg × 12 = 6 kg', ru: '0,5 кг × 12 = 6 кг' }, nominalG: 500, toleranceG: 7.5, tolerance: { uz: '492,5–507,5 g', ru: '492,5–507,5 г' } },
  { id: 'onion', group: 'onion', name: { uz: 'Piyoz', ru: 'Лук' }, pack: { uz: '0,5 kg × 12 = 6 kg', ru: '0,5 кг × 12 = 6 кг' }, nominalG: 500, toleranceG: 7.5, tolerance: { uz: '492,5–507,5 g', ru: '492,5–507,5 г' } },
  { id: 'lemon', group: 'lemon', name: { uz: 'Limon', ru: 'Лимон' }, pack: { uz: '2 dona × 12 paket', ru: '2 шт × 12 пакетов' }, nominalG: null, toleranceG: null, tolerance: { uz: '2 dona, sog\'lom', ru: '2 шт, без дефектов' } },
  { id: 'cucumber', group: 'cucumber', name: { uz: 'Bodring', ru: 'Огурец' }, pack: { uz: '1 kg × 6 = 6 kg', ru: '1 кг × 6 = 6 кг' }, nominalG: 1000, toleranceG: 10, tolerance: { uz: '990–1010 g', ru: '990–1010 г' } },
]

/** Journal product names are free text in Latin or Cyrillic ("Aysberg Salati 1kg", "Коулслоу15", "Пиёз 6"). */
const LATIN_GROUPS: [RegExp, string][] = [
  [/a[iy]sberg|iceberg|айсбер/i, 'iceberg'],
  [/tomat|tamat|pomidor|yomat|тамат/i, 'tomato'],
  [/kou?s?l|cole|слоу|коул/i, 'koul'],
  [/piyoz|luk\b|onion|пи[её]з|луп/i, 'onion'],
  [/limon|lemon/i, 'lemon'],
  [/bodring|cucumber|бодринг/i, 'cucumber'],
]

export function journalGroupOf(name: string | null | undefined): string | null {
  const s = String(name || '').trim()
  if (!s) return null
  const g = planGroupOf(s)
  if (g) return g
  for (const [rx, id] of LATIN_GROUPS) if (rx.test(s)) return id
  return null
}

// ---------------------------------------------------------------------------
// Journals of the day
// ---------------------------------------------------------------------------

export interface DayJournals {
  rawTemp: { time: string; temp: number | null; ok: boolean }[]
  disinfection: { time: string; ppm: number | null; temp: number | null; ok: boolean; note?: string | null }[]
  calibration: { time: string; product: string; mm: number | null; ok: boolean }[]
  fssc: { time: string; product: string; nominalG: number | null; actualG: number | null; seal: boolean; metal: boolean; ok: boolean }[]
  process: { time: string; gpTemp: number | null; ok: boolean }[]
}

export const emptyJournals = (): DayJournals => ({ rawTemp: [], disinfection: [], calibration: [], fssc: [], process: [] })

/** Weights are typed both as kg (1, 0.5, 1.005) and as grams (1000, 505). */
export function toGrams(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v) || v <= 0) return null
  return v < 20 ? Math.round(v * 1000 * 10) / 10 : v
}

export function minutesOf(time: string | null | undefined): number | null {
  const m = String(time || '').match(/(\d{1,2})\D(\d{2})/)
  if (!m) return null
  const h = Number(m[1])
  const mm = Number(m[2])
  return h < 24 && mm < 60 ? h * 60 + mm : null
}

/** Puts each timed value into the nearest free slot ("08:00" .. "18:00"); slots without a time label take what is left. */
export function fillSlots(slotLabels: string[], entries: { time: string; value: number | null }[]): (number | null)[] {
  const out: (number | null)[] = slotLabels.map(() => null)
  const slotMin = slotLabels.map(minutesOf)
  const sorted = entries.filter((e) => e.value != null).sort((a, b) => (minutesOf(a.time) ?? 0) - (minutesOf(b.time) ?? 0))
  for (const e of sorted) {
    const t = minutesOf(e.time)
    let best = -1
    let bestDist = Infinity
    slotMin.forEach((s, i) => {
      if (out[i] != null) return
      const d = s == null || t == null ? 10_000 : Math.abs(s - t)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    })
    if (best >= 0) out[best] = e.value
  }
  return out
}

/** up to 3 decimals: chlorine is logged as 0.03 ppm, temperatures as 2.4 */
const fmt = (n: number) => String(Math.round(n * 1000) / 1000)

/**
 * Readings to put into the form for a new checklist, only for the fields that are still empty.
 * The worst value is taken where several journal rows share one field (weights, finished product temperature).
 */
export function prefillFromJournals(j: DayJournals, form: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {}
  const set = (key: string, v: number | string | null) => {
    if (v == null || v === '') return
    if (String(form[key] ?? '').trim() !== '') return
    out[key] = typeof v === 'number' ? fmt(v) : v
  }
  const pt = (n: number) => CONTROL_POINTS.find((p) => p.n === n)!

  const raw = fillSlots(pt(1).readings!.map((r) => (r.label === '+' ? '' : r.label)), j.rawTemp.map((r) => ({ time: r.time, value: r.temp })))
  pt(1).readings!.forEach((r, i) => set(r.key, raw[i]))

  const dezT = fillSlots(SLOTS6, j.disinfection.map((r) => ({ time: r.time, value: r.temp })))
  pt(4).readings!.forEach((r, i) => set(r.key, dezT[i]))
  const dezC = fillSlots(SLOTS6, j.disinfection.map((r) => ({ time: r.time, value: r.ppm })))
  pt(5).readings!.forEach((r, i) => set(r.key, dezC[i]))

  const cuts = new Map<string, number>()
  for (const c of j.calibration) {
    if (c.mm == null) continue
    const spec = PACK_SPECS.find((s) => s.group === journalGroupOf(c.product))
    cuts.set(spec ? spec.name.uz : c.product.trim().split(/\s{2,}|\.\s/)[0], c.mm)
  }
  if (cuts.size) set('cuttingSize', [...cuts].map(([p, mm]) => `${p} ${fmt(mm)}`).join(', '))

  const worst = (nominal: number) => {
    let pick: number | null = null
    for (const f of j.fssc) {
      if (f.nominalG !== nominal || f.actualG == null) continue
      if (pick == null || Math.abs(f.actualG - nominal) > Math.abs(pick - nominal)) pick = f.actualG
    }
    return pick
  }
  set('weight1kg', worst(1000))
  set('weight500g', worst(500))

  const morning = j.process.filter((p) => p.gpTemp != null && (minutesOf(p.time) ?? 0) < 13 * 60).map((p) => p.gpTemp!)
  const evening = j.process.filter((p) => p.gpTemp != null && (minutesOf(p.time) ?? 0) >= 13 * 60).map((p) => p.gpTemp!)
  if (morning.length) set('fgStoreTemp', Math.max(...morning))
  if (evening.length) set('fgStoreTemp2', Math.max(...evening))
  return out
}

/** Journal rows that back a control point: shown under the point, and a not-OK row fails it. */
export function journalRowsFor(p: ControlPoint, j: DayJournals): { label: string; ok: boolean }[] {
  switch (p.source) {
    case 'rawTemp':
      return j.rawTemp.map((r) => ({ label: `${r.time} ${r.temp == null ? '—' : fmt(r.temp) + '°C'}`, ok: r.ok }))
    case 'disinfectionTemp':
      return j.disinfection.map((r) => ({ label: `${r.time} ${r.temp == null ? '—' : fmt(r.temp) + '°C'}`, ok: r.temp == null || (r.temp >= 2 && r.temp <= 6) }))
    case 'disinfectionPpm':
      return j.disinfection.map((r) => ({ label: `${r.time} ${r.ppm == null ? '—' : fmt(r.ppm) + ' ppm'}`, ok: r.ok }))
    case 'calibration':
      return j.calibration.map((r) => ({ label: `${r.time} ${shortProduct(r.product)} ${r.mm == null ? '' : fmt(r.mm) + ' mm'}`.trim(), ok: r.ok }))
    case 'fsscWeight':
      return j.fssc.filter((r) => r.actualG != null).map((r) => ({ label: `${r.time} ${shortProduct(r.product)} ${fmt(r.actualG!)} g`, ok: weightOk(r.nominalG, r.actualG) !== false }))
    case 'fsscSeal':
      return j.fssc.map((r) => ({ label: `${r.time} ${shortProduct(r.product)}`, ok: r.seal }))
    case 'fsscMetal':
      return j.fssc.map((r) => ({ label: `${r.time} ${shortProduct(r.product)}`, ok: r.metal }))
    case 'processGp':
      return j.process.filter((r) => r.gpTemp != null).map((r) => ({ label: `${r.time} ${fmt(r.gpTemp!)}°C`, ok: r.gpTemp! >= 1 && r.gpTemp! <= 5 }))
    default:
      return []
  }
}

export function shortProduct(name: string): string {
  const spec = PACK_SPECS.find((s) => s.group === journalGroupOf(name))
  return spec ? spec.name.uz : name.trim().slice(0, 18)
}

export function weightOk(nominalG: number | null, actualG: number | null): boolean | null {
  if (nominalG == null || actualG == null) return null
  const tol = nominalG >= 1000 ? 10 : nominalG >= 500 ? 7.5 : null
  if (tol == null) return null
  return Math.abs(actualG - nominalG) <= tol + 1e-9
}

export function parseReading(v: unknown): number | null {
  const s = String(v ?? '').trim().replace(',', '.').replace(/^\+/, '')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** true / false when out of the norm, null when the reading is empty or has no numeric norm. */
export function readingInNorm(r: Reading, v: unknown): boolean | null {
  if (r.min == null && r.max == null) return null
  const n = parseReading(v)
  if (n == null) return null
  if (r.min != null && n < r.min - 1e-9) return false
  if (r.max != null && n > r.max + 1e-9) return false
  return true
}

/** The status the readings, ticks and journal rows point to; null when they say nothing. */
export function suggestStatus(p: ControlPoint, form: Record<string, any>, j: DayJournals): Status {
  const results = (p.readings || []).map((r) => readingInNorm(r, form[r.key]))
  const rows = journalRowsFor(p, j)
  if (results.includes(false) || rows.some((r) => !r.ok)) return false
  if (p.checks) return p.checks.every((c) => form[c.key] === true) ? true : null
  if (results.includes(true) || rows.length > 0) return true
  return null
}

export function effectiveStatus(p: ControlPoint, form: Record<string, any>, j: DayJournals): Status {
  const own = form[p.okKey]
  return own === true || own === false ? own : suggestStatus(p, form, j)
}

// ---------------------------------------------------------------------------
// Packing status per product
// ---------------------------------------------------------------------------

export function packSuggestion(spec: PackSpec, j: DayJournals): { status: Status; checks: number; worstG: number | null } {
  const rows = j.fssc.filter((f) => journalGroupOf(f.product) === spec.group)
  let worstG: number | null = null
  let bad = false
  for (const r of rows) {
    if (!r.seal || !r.metal) bad = true
    if (r.actualG != null && spec.nominalG != null) {
      if (worstG == null || Math.abs(r.actualG - spec.nominalG) > Math.abs(worstG - spec.nominalG)) worstG = r.actualG
      if (Math.abs(r.actualG - spec.nominalG) > (spec.toleranceG ?? 0) + 1e-9) bad = true
    }
  }
  return { status: rows.length === 0 ? null : !bad, checks: rows.length, worstG }
}

// ---------------------------------------------------------------------------
// Summary of a saved checklist (archive list)
// ---------------------------------------------------------------------------

export function summarize(formData: unknown): { ok: number; fail: number; unchecked: number; failed: string[] } {
  let f: Record<string, any> = {}
  try {
    f = typeof formData === 'string' ? JSON.parse(formData) : ((formData as any) ?? {})
  } catch {
    f = {}
  }
  let ok = 0
  let fail = 0
  let unchecked = 0
  const failed: string[] = []
  for (const p of CONTROL_POINTS) {
    const v = f[p.okKey]
    if (v === true) ok++
    else if (v === false) {
      fail++
      failed.push(p.title.uz)
    } else unchecked++
  }
  return { ok, fail, unchecked, failed }
}

/** What blocks saving: unchecked points, and failed points without the action taken. */
export function saveProblems(form: Record<string, any>, j: DayJournals): { unchecked: number[]; noAction: number[] } {
  const unchecked: number[] = []
  const noAction: number[] = []
  for (const p of CONTROL_POINTS) {
    const s = effectiveStatus(p, form, j)
    if (s == null) unchecked.push(p.n)
    else if (s === false && !String(form[p.actKey] ?? '').trim()) noAction.push(p.n)
  }
  return { unchecked, noAction }
}
