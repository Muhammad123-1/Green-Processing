/**
 * Reads the production report workbook (ПРИХОД, Расход, ГП and the daily "Расход сырья ..." sheets) into
 * plain data. Runs in the browser (so a large file never has to be uploaded: Vercel accepts at most
 * 4.5 MB per request) and on the server for small uploads. Works on the xlsxLite sheet interface.
 */
import { toNum, parseExcelDate, EXPENSE_FIELDS, normKey, matchSyrye12Key } from '@/lib/shopReport'
import type { LiteCell, LiteSheet } from '@/lib/xlsxLite'

export interface ShopReportArrival {
  date: string
  nomenclature: string
  quantity: number
  supplier: string
  batch: string
}

export interface ParsedShopReport {
  arrivals: ShopReportArrival[]
  emptyArrivals: Array<{ date: string; nomenclature: string; supplier: string }>
  flatExpensesMap: Record<string, Record<string, number>>
  gpMap: Record<string, Record<string, number>>
  blocksMap: Record<string, any>
  dates: string[]
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0
  const r = Math.round(n * 100) / 100
  return Math.abs(r) < 0.01 ? 0 : r
}

function getCellValueNum(cell: LiteCell | undefined): number {
  if (!cell) return 0
  const v = cell.result !== undefined && cell.result !== null ? cell.result : cell.value
  if (v === null || v === undefined || v === '') return 0
  if (typeof v === 'object' && (v as any).error) return 0
  return round2(toNum(v))
}

function getCellValueStr(cell: LiteCell | undefined): string {
  if (!cell) return ''
  const v = cell.result !== undefined && cell.result !== null ? cell.result : cell.value
  if (v === null || v === undefined) return ''
  if (typeof v === 'object' && (v as any).error) return ''
  return String(v ?? '').trim()
}

export function parseShopReportSheets(sheets: LiteSheet[]): ParsedShopReport {
  const arrivals: any[] = []
  const emptyArrivals: Array<{ date: string; nomenclature: string; supplier: string }> = []
  const flatExpensesMap: Record<string, Record<string, number>> = {}
  const gpMap: Record<string, Record<string, number>> = {}
  const blocksMap: Record<string, any> = {}
  const datesFound = new Set<string>()

  for (const sheet of sheets) {
    const rowCount = sheet.rowCount
    if (rowCount === 0) continue

    for (let i = 1; i <= rowCount; i++) {
      const row = sheet.getRow(i)
      const col1Val = getCellValueStr(row.getCell(1)).toLowerCase()
      const col2Val = getCellValueStr(row.getCell(2)).toLowerCase()

      // 1. Detect "Приход" Flat Table
      // Col 1 is "Дата", Col 2 has "номенклатура" or "наименование"
      if (col1Val === 'дата' && (col2Val.includes('номенклатура') || col2Val.includes('наименование'))) {
        let blankCount = 0
        for (let r = i + 1; r <= rowCount; r++) {
          const arrRow = sheet.getRow(r)
          const c1 = arrRow.getCell(1).value
          const c2 = arrRow.getCell(2).value

          if (!c1 && !c2) {
            blankCount++
            if (blankCount > 35) break // allow blank lines, stop after 35 empty rows
            continue
          }
          blankCount = 0

          const dateStr = parseExcelDate(c1)
          const nomenclature = getCellValueStr(arrRow.getCell(2))
          const qty = getCellValueNum(arrRow.getCell(3))
          if (!dateStr || !nomenclature) continue

          if (qty <= 0) {
            emptyArrivals.push({
              date: dateStr,
              nomenclature,
              supplier: getCellValueStr(arrRow.getCell(4)),
            })
            continue
          }

          datesFound.add(dateStr)
          arrivals.push({
            date: dateStr,
            nomenclature,
            quantity: qty,
            supplier: getCellValueStr(arrRow.getCell(4)),
            batch: getCellValueStr(arrRow.getCell(5)),
          })
        }
      }

      // 2. Detect "Расход" Flat Table
      // Format A: Col 1 is "Число" or "Дата" (monthly sheets)
      // Format B: Col 1 is "№" and Col 2 is "Sana (Дата)" (master sheet "2. Расход (Chiqim)")
      const isMasterExpenseSheet =
        (col1Val === '№' || col1Val === 'no') && (col2Val.includes('дата') || col2Val.includes('sana'))
      const isMonthlyExpenseSheet =
        col1Val === 'число' ||
        (col1Val === 'дата' && !col2Val.includes('номенклатура') && !col2Val.includes('наименование'))

      if (isMasterExpenseSheet || isMonthlyExpenseSheet) {
        const dateCol = isMasterExpenseSheet ? 2 : 1
        const startMatCol = isMasterExpenseSheet ? 3 : 2

        const cleanExpenseHeader = (raw: string): string => {
          const s = raw.replace(/\((?:кг|kg|шт|dona|л|литр|бут)\)/gi, '').trim()
          for (const f of EXPENSE_FIELDS) {
            if (
              f.aliases.some(
                (a) =>
                  normKey(a) === normKey(s) ||
                  normKey(a) === normKey(raw)
              )
            ) {
              return f.aliases[0]
            }
          }
          return s
        }

        const expHeaders: { col: number; name: string }[] = []
        for (let c = startMatCol; c <= 40; c++) {
          const h = getCellValueStr(row.getCell(c))
          if (
            h &&
            !h.toLowerCase().includes('дата') &&
            !h.toLowerCase().includes('число') &&
            !h.toLowerCase().includes('sana') &&
            !h.toLowerCase().includes('jami') &&
            !h.toLowerCase().includes('итого')
          ) {
            expHeaders.push({ col: c, name: cleanExpenseHeader(h) })
          }
        }

        if (expHeaders.length >= 3) {
          let blankCount = 0
          for (let r = i + 1; r <= rowCount; r++) {
            const expRow = sheet.getRow(r)
            const dateVal = expRow.getCell(dateCol).value
            if (!dateVal) {
              blankCount++
              if (blankCount > 35) break
              continue
            }
            blankCount = 0

            const dateStr = parseExcelDate(dateVal)
            if (!dateStr) continue

            datesFound.add(dateStr)
            const materials: Record<string, number> = {}
            for (const h of expHeaders) {
              const val = getCellValueNum(expRow.getCell(h.col))
              if (val > 0) materials[h.name] = val
            }
            if (Object.keys(materials).length > 0) {
              flatExpensesMap[dateStr] = { ...(flatExpensesMap[dateStr] || {}), ...materials }
            }
          }
        }
      }

      // 3. Detect "ГП" (Готовая Продукция) Flat Table (e.g. in ПРИХОД sheet at col 7+ or in separate ГП sheet)
      for (let c = 1; c <= 30; c++) {
        const cellVal = getCellValueStr(row.getCell(c)).toLowerCase()
        if (cellVal === 'дата' || cellVal === 'date') {
          const nextVal = getCellValueStr(row.getCell(c + 1)).toLowerCase()
          const prevRowHeader = getCellValueStr(sheet.getRow(i - 1).getCell(c)).toLowerCase()
          const prevRowHeader2 = getCellValueStr(sheet.getRow(i - 1).getCell(c + 1)).toLowerCase()

          const isGP =
            sheet.name.trim().toLowerCase() === 'гп' ||
            prevRowHeader.includes('гп') ||
            prevRowHeader2.includes('гп') ||
            nextVal.includes('айсберг') ||
            nextVal.includes('айзберг') ||
            nextVal.includes('aysberg') ||
            nextVal.includes('ayzberg') ||
            nextVal.includes('томат') ||
            nextVal.includes('коул')

          if (isGP && !nextVal.includes('номенклатура') && !nextVal.includes('наименование')) {
            const gpHeaders: { col: number; name: string }[] = []
            for (let colIdx = c + 1; colIdx <= c + 25; colIdx++) {
              const h = getCellValueStr(row.getCell(colIdx))
              if (h && !h.toLowerCase().includes('дата')) {
                gpHeaders.push({ col: colIdx, name: h })
              } else if (!h && gpHeaders.length >= 3) {
                break
              }
            }

            if (gpHeaders.length >= 2) {
              let blankCount = 0
              for (let r = i + 1; r <= rowCount; r++) {
                const dRow = sheet.getRow(r)
                const dVal = dRow.getCell(c).value
                if (!dVal) {
                  blankCount++
                  if (blankCount > 35) break
                  continue
                }
                blankCount = 0

                const dateStr = parseExcelDate(dVal)
                if (dateStr) {
                  datesFound.add(dateStr)
                  const dailyGP: Record<string, number> = {}
                  gpHeaders.forEach((h) => {
                    const num = getCellValueNum(dRow.getCell(h.col))
                    if (num > 0) dailyGP[h.name] = num
                  })
                  if (Object.keys(dailyGP).length > 0) {
                    gpMap[dateStr] = { ...(gpMap[dateStr] || {}), ...dailyGP }
                  }
                }
              }
            }
          }
        }
      }

      // 4. Detect Daily Blocks (Расход сырья и материалов на выпуск ГП)
      if (
        row.getCell(6).value?.toString().trim() === 'Расход сырья и материалов на выпуск ГП' ||
        row.getCell(4).value?.toString().trim() === 'Расход сырья и материалов на выпуск ГП' ||
        row.getCell(1).value?.toString().trim() === 'Расход сырья и материалов на выпуск ГП' ||
        ((row.values as any[]) || []).some((v: any) => v?.toString().includes('Расход сырья и материалов на выпуск ГП'))
      ) {
        let dateStr = ''
        const matrix: any = {}
        const outputs: any = {}
        const balances: {
          start: Record<string, number>
          income: Record<string, number>
          expense: Record<string, number>
          end: Record<string, number>
        } = {
          start: {},
          income: {},
          expense: {},
          end: {},
        }

        const endRow = Math.min(i + 45, rowCount)

        // Prefer sheet name date if the sheet is a daily tab (e.g. "24.11.2026", "25.07.2026 (2)")
        const cleanSheetName = sheet.name.replace(/\(\d+\)/g, '').replace(/[()]/g, '').trim()
        const sheetDate = parseExcelDate(cleanSheetName)
        if (sheetDate) {
          dateStr = sheetDate
        }

        // Parse "Сырье" daily balance table ("остатка начало дня", "приход", "расход", "остатка конец дня")
        for (let r = i; r <= endRow; r++) {
          const tempRow = sheet.getRow(r)
          let labelCol = -1
          for (let c = 1; c <= 35; c++) {
            const val = getCellValueStr(tempRow.getCell(c)).toLowerCase()
            if (val.includes('остатка начало дня') || val.includes('остаток на начало')) {
              labelCol = c
              break
            }
          }
          if (labelCol !== -1) {
            const headerRow = sheet.getRow(r - 1)
            const headerDate = parseExcelDate(headerRow.getCell(labelCol).value)
            if (!dateStr && headerDate) {
              dateStr = headerDate
            }

            const colKeyMap: Record<number, string> = {}
            for (let c = labelCol + 1; c <= labelCol + 16; c++) {
              const hStr = getCellValueStr(headerRow.getCell(c))
              const matKey = matchSyrye12Key(hStr)
              if (matKey) {
                colKeyMap[c] = matKey
              }
            }

            const balanceRowDefs: Array<{ offset: number; key: 'start' | 'income' | 'expense' | 'end' }> = [
              { offset: 0, key: 'start' },
              { offset: 1, key: 'income' },
              { offset: 2, key: 'expense' },
              { offset: 3, key: 'end' },
            ]

            for (const rd of balanceRowDefs) {
              const targetRow = sheet.getRow(r + rd.offset)
              for (const [colIdxStr, matKey] of Object.entries(colKeyMap)) {
                let val = getCellValueNum(targetRow.getCell(Number(colIdxStr)))
                if (rd.key === 'end' && val < 0 && Math.abs(val) < 0.05) {
                  val = 0
                }
                if (val > 0 || rd.key === 'end') {
                  balances[rd.key][matKey] = Math.max(0, val)
                }
              }
            }
            break
          }
        }

        if (!dateStr) {
          for (let r = i; r <= Math.min(i + 15, rowCount); r++) {
            const tempRow = sheet.getRow(r)
            tempRow.eachCell((cell) => {
              const parsed = parseExcelDate(cell.value)
              if (parsed && !dateStr) dateStr = parsed
            })
            if (dateStr) break
          }
        }

        if (!dateStr) continue
        datesFound.add(dateStr)

        let matrixStartRow = i + 3
        for (let r = i; r <= i + 10; r++) {
          const c1 = sheet.getRow(r).getCell(1).value?.toString() || ''
          const c2 = sheet.getRow(r).getCell(2).value?.toString() || ''
          const isIcebergRow =
            c1.includes('Салат Айсберг') ||
            c1.includes('Салат Айзберг') ||
            c1.includes('Айсберг') ||
            c1.includes('Айзберг') ||
            c2.includes('Салат Айсберг') ||
            c2.includes('Салат Айзберг') ||
            c2.includes('Айсберг') ||
            c2.includes('Айзберг')
          if (isIcebergRow) {
            matrixStartRow = r
            break
          }
        }

        const colOffset = sheet.getRow(matrixStartRow).getCell(1).value ? 1 : 2

        for (let r = matrixStartRow; r < matrixStartRow + 16; r++) {
          const rawName = getCellValueStr(sheet.getRow(r).getCell(colOffset))
          if (!rawName || rawName.includes('Выход ГП') || rawName.includes('Наименование ГП')) break
          matrix[rawName] = matrix[rawName] || {}
          const prihodVal = getCellValueNum(sheet.getRow(r).getCell(colOffset + 1))
          if (prihodVal > 0) {
            matrix[rawName]['Приход в цех'] = prihodVal
          }
          for (let c = 0; c < 16; c++) {
            const val = getCellValueNum(sheet.getRow(r).getCell(colOffset + 2 + c))
            if (val > 0) {
              const headerName =
                getCellValueStr(sheet.getRow(matrixStartRow - 1).getCell(colOffset + 2 + c)) || `Col_${c}`
              if (headerName && !headerName.includes('Сырье')) {
                matrix[rawName][headerName] = val
              }
            }
          }
        }

        let outputStartRow = i + 25
        for (let r = i; r <= i + 35; r++) {
          if (
            getCellValueStr(sheet.getRow(r).getCell(colOffset)).includes('Выход ГП КФС') ||
            getCellValueStr(sheet.getRow(r).getCell(colOffset + 1)).includes('Выход ГП КФС')
          ) {
            outputStartRow = r + 2
            break
          }
        }

        for (let r = outputStartRow; r < outputStartRow + 15; r++) {
          const fgName = getCellValueStr(sheet.getRow(r).getCell(colOffset))
          if (!fgName || fgName.includes('% расхода') || fgName.includes('% Брака')) break
          const kg = getCellValueNum(sheet.getRow(r).getCell(colOffset + 1))
          const upakovki = getCellValueNum(sheet.getRow(r).getCell(colOffset + 2))
          const korobki = getCellValueNum(sheet.getRow(r).getCell(colOffset + 3))
          const ses = getCellValueNum(sheet.getRow(r).getCell(colOffset + 4))
          const kitchen = getCellValueNum(sheet.getRow(r).getCell(colOffset + 5))
          if (kg > 0 || upakovki > 0 || korobki > 0 || ses > 0 || kitchen > 0) {
            outputs[fgName] = {
              ...(kg > 0 ? { kg } : {}),
              ...(upakovki > 0 ? { upakovki } : {}),
              ...(korobki > 0 ? { korobki } : {}),
              ...(ses > 0 ? { ses } : {}),
              ...(kitchen > 0 ? { kitchen } : {}),
            }
          }
        }

        blocksMap[dateStr] = { date: dateStr, matrix, outputs, balances }
        i = endRow
      }
    }
  }

  return { arrivals, emptyArrivals, flatExpensesMap, gpMap, blocksMap, dates: Array.from(datesFound).sort() }
}

const YMD = /^\d{4}-\d{2}-\d{2}$/
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const isNumMap = (v: unknown) => isObj(v) && Object.values(v).every((x) => typeof x === 'number' && Number.isFinite(x))

/** Checks data parsed in the browser before it is written; returns an error text or the data. */
export function validateParsedShopReport(p: unknown): ParsedShopReport | string {
  if (!isObj(p)) return "Fayl ma'lumotlari yuborilmadi"
  const { arrivals, emptyArrivals, flatExpensesMap, gpMap, blocksMap, dates } = p
  if (!Array.isArray(arrivals) || !Array.isArray(emptyArrivals) || !Array.isArray(dates)) return "Fayl ma'lumotlari noto'g'ri"
  if (arrivals.length > 50_000) return 'Kirim qatorlari juda ko‘p (50 000 dan ortiq)'
  for (const a of arrivals) {
    if (!isObj(a) || !YMD.test(a.date) || typeof a.nomenclature !== 'string' || !a.nomenclature.trim()) return "Kirim qatori noto'g'ri"
    if (typeof a.quantity !== 'number' || !Number.isFinite(a.quantity) || a.quantity <= 0) return `Kirim miqdori noto'g'ri: ${a.nomenclature}`
    if (typeof a.supplier !== 'string' || typeof a.batch !== 'string') return "Kirim qatori noto'g'ri"
  }
  for (const a of emptyArrivals) if (!isObj(a) || !YMD.test(a.date) || typeof a.nomenclature !== 'string' || typeof a.supplier !== 'string') return "Kirim qatori noto'g'ri"
  for (const m of [flatExpensesMap, gpMap]) {
    if (!isObj(m)) return "Fayl ma'lumotlari noto'g'ri"
    for (const [d, v] of Object.entries(m)) if (!YMD.test(d) || !isNumMap(v)) return "Rasxod / GP ma'lumotlari noto'g'ri"
  }
  if (!isObj(blocksMap)) return "Fayl ma'lumotlari noto'g'ri"
  for (const [d, b] of Object.entries(blocksMap)) {
    if (!YMD.test(d) || !isObj(b) || b.date !== d || !isObj(b.matrix) || !isObj(b.outputs) || !isObj(b.balances)) return "Sex hisoboti bloki noto'g'ri"
    if (!Object.values(b.matrix).every(isNumMap) || !Object.values(b.outputs).every(isNumMap)) return "Sex hisoboti bloki noto'g'ri"
    if (!['start', 'income', 'expense', 'end'].every((k) => isNumMap(b.balances[k] ?? {}))) return "Sex hisoboti qoldiqlari noto'g'ri"
  }
  if (!dates.every((d) => typeof d === 'string' && YMD.test(d))) return "Sanalar noto'g'ri"
  return p as unknown as ParsedShopReport
}
