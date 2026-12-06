/**
 * Fast, read-only .xlsx reader (browser and server).
 *
 * ExcelJS builds an object for every styled cell: the production report workbook has ~118 sheets, 15 of
 * them formatted out to column ACM x 1270 rows, and ExcelJS did not finish loading it in over an hour.
 * This reader keeps only the cells that hold a value (the cached formula results included), so the same
 * file is read in a few seconds.
 *
 * It exposes the small part of the ExcelJS API the importers use:
 *   sheet.name, sheet.rowCount, sheet.getRow(r).getCell(c).value / .result, row.values, row.eachCell
 * Cell values: number | string | boolean | Date (for date-formatted numbers) | null. Formula cells give
 * their cached result as `value` (ExcelJS gives { formula, result }); error cells give null.
 */
import JSZip from 'jszip'

export type LiteValue = number | string | boolean | Date | null

export interface LiteCell {
  value: LiteValue
  result?: undefined
}

export interface LiteRow {
  getCell(col: number): LiteCell
  /** 1-based like ExcelJS (index 0 is empty) */
  values: LiteValue[]
  eachCell(cb: (cell: LiteCell, col: number) => void): void
}

export interface LiteSheet {
  name: string
  rowCount: number
  getRow(row: number): LiteRow
}

const EMPTY_CELL: LiteCell = { value: null }

const decode = (s: string) =>
  s.indexOf('&') < 0
    ? s
    : s
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
        .replace(/&amp;/g, '&')

/** text of an <si> / <is> element: all <t> runs, phonetic runs (<rPh>) excluded */
function richText(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  let out = ''
  for (const m of clean.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) out += m[1] ? decode(m[1]) : ''
  return out
}

function colIndex(ref: string): number {
  let n = 0
  for (let i = 0; i < ref.length; i++) {
    const c = ref.charCodeAt(i)
    if (c < 65 || c > 90) break
    n = n * 26 + (c - 64)
  }
  return n
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57])

function isDateFormat(code: string): boolean {
  const s = code
    .replace(/"[^"]*"/g, '')
    .replace(/\\./g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/_.|\*./g, '')
  return /[dy]/i.test(s) || (/m/i.test(s) && !/[0#?]/.test(s))
}

const serialToDate = (n: number) => new Date(Math.round((n - 25569) * 86_400_000))

class Sheet implements LiteSheet {
  rowCount = 0
  private rows = new Map<number, Map<number, LiteValue>>()
  constructor(public name: string) {}

  set(r: number, c: number, v: LiteValue) {
    let row = this.rows.get(r)
    if (!row) this.rows.set(r, (row = new Map()))
    row.set(c, v)
    if (r > this.rowCount) this.rowCount = r
  }

  getRow(r: number): LiteRow {
    const cells = this.rows.get(r)
    return {
      getCell: (c: number) => {
        const v = cells?.get(c)
        return v === undefined ? EMPTY_CELL : { value: v }
      },
      get values() {
        const arr: LiteValue[] = []
        if (cells) for (const [c, v] of cells) arr[c] = v
        return arr
      },
      eachCell: (cb) => {
        if (!cells) return
        for (const c of [...cells.keys()].sort((a, b) => a - b)) cb({ value: cells.get(c)! }, c)
      },
    }
  }
}

export async function readXlsx(data: ArrayBuffer | Uint8Array | Buffer): Promise<LiteSheet[]> {
  const zip = await JSZip.loadAsync(data)
  const text = async (p: string) => (await zip.file(p)?.async('string')) ?? ''

  const strings: string[] = []
  for (const m of (await text('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)) strings.push(m[1] ? richText(m[1]) : '')

  // style index -> is a date format
  const styles = await text('xl/styles.xml')
  const custom = new Map<number, string>()
  for (const m of styles.matchAll(/<numFmt\s+numFmtId="(\d+)"\s+formatCode="([^"]*)"/g)) custom.set(Number(m[1]), decode(m[2]))
  const dateStyle: boolean[] = []
  const xfs = styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] || ''
  for (const m of xfs.matchAll(/<xf\b([^>]*?)\/?>/g)) {
    const id = Number(m[1].match(/numFmtId="(\d+)"/)?.[1] || 0)
    dateStyle.push(BUILTIN_DATE_FORMATS.has(id) || (custom.has(id) && isDateFormat(custom.get(id)!)))
  }

  // sheet order and names from the workbook, targets from its relationships
  const rels = new Map<string, string>()
  for (const m of (await text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = m[1].match(/\bId="([^"]+)"/)?.[1]
    const target = m[1].match(/\bTarget="([^"]+)"/)?.[1]
    if (id && target) rels.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`)
  }

  const sheets: LiteSheet[] = []
  for (const m of (await text('xl/workbook.xml')).matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = decode(m[1].match(/\bname="([^"]*)"/)?.[1] || '')
    const rid = m[1].match(/\br:id="([^"]+)"/)?.[1] || m[1].match(/\bid="([^"]+)"/)?.[1] || ''
    const path = rels.get(rid)
    if (!path) continue
    const sheet = new Sheet(name)
    const xml = await text(path)
    const body = xml.slice(xml.indexOf('<sheetData'), xml.lastIndexOf('</sheetData>'))
    let autoRow = 0
    for (const rm of body.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rAttr = rm[1].match(/\br="(\d+)"/)?.[1]
      const r = rAttr ? Number(rAttr) : autoRow + 1
      autoRow = r
      if (!rm[2]) continue
      let autoCol = 0
      for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1]
        const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1]
        const c = ref ? colIndex(ref) : autoCol + 1
        autoCol = c
        const inner = cm[2]
        if (!inner) continue
        const t = attrs.match(/\bt="(\w+)"/)?.[1] || 'n'
        let value: LiteValue = null
        if (t === 'inlineStr') {
          const is = inner.match(/<is>([\s\S]*?)<\/is>/)?.[1]
          value = is ? richText(is) : null
        } else {
          const raw = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1]
          if (raw === undefined) continue
          if (t === 's') value = strings[Number(raw)] ?? ''
          else if (t === 'str') value = decode(raw)
          else if (t === 'b') value = raw === '1'
          else if (t === 'e') value = null
          else {
            const n = Number(raw)
            if (!Number.isFinite(n)) continue
            const s = Number(attrs.match(/\bs="(\d+)"/)?.[1] || 0)
            value = dateStyle[s] ? serialToDate(n) : n
          }
        }
        if (value === null || value === '') continue
        sheet.set(r, c, value)
      }
    }
    sheets.push(sheet)
  }
  return sheets
}
