import { NextRequest, NextResponse } from 'next/server'
import ExcelJS from 'exceljs'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import { canUseDriverExamJournal, canUseFirstAidJournal, canUseKitchenJournals, canUseMedicalExams, isYmd, tashkentToday } from '@/lib/sanpinJournals'
import { refreshMedicalExamStatuses } from '@/lib/medicalExamStatus'
import { SANPIN_SHEETS, type SanpinSheet } from '@/lib/sanpinSheets'

/**
 * One designed Excel workbook with every SanPiN journal on its own sheet (plus a contents sheet).
 * GET ?date=YYYY-MM-DD&period=day|month|all&focus=<journal id opened first>
 * Only the journals the user's role may read are included. Medosmotr is the current list (not by date).
 */

const NAVY = 'FF1F3A5F'
const FILL: Record<string, string> = { bad: 'FFFDE2E2', warn: 'FFFEF3C7', zebra: 'FFF6F8FB' }
const thin = { style: 'thin' as const, color: { argb: 'FF9AA5B4' } }
const border = { top: thin, left: thin, bottom: thin, right: thin }

function periodOf(sp: URLSearchParams) {
  const date = sp.get('date')?.trim() || tashkentToday()
  if (!isYmd(date)) throw Object.assign(new Error("Sana noto'g'ri"), { status: 400 })
  const period = (sp.get('period') || 'day') as 'day' | 'month' | 'all'
  const dmy = date.split('-').reverse().join('.')
  if (period === 'all') return { where: {}, label: 'Барча ёзувлар', file: 'barchasi' }
  if (period === 'month') {
    const ym = date.slice(0, 7)
    return { where: { date: { startsWith: ym } }, label: `${ym.split('-').reverse().join('.')} ой`, file: ym }
  }
  return { where: { date }, label: dmy, file: date }
}

function addJournalSheet(wb: ExcelJS.Workbook, def: SanpinSheet, rows: any[], periodLabel: string) {
  const cols = def.columns
  const last = cols.length + 1
  const ws = wb.addWorksheet(def.sheetName, {
    properties: { defaultRowHeight: 18 },
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.35, right: 0.35, top: 0.5, bottom: 0.55, header: 0.2, footer: 0.25 },
      printTitlesRow: '4:4',
    },
    headerFooter: { oddFooter: `&L${def.sheetName}&C&P / &N&R«Green Processing»` },
    views: [{ state: 'frozen', ySplit: 4, showGridLines: false }],
  })
  ws.columns = [{ width: 5 }, ...cols.map((c) => ({ width: c.width }))]

  ws.mergeCells(1, 1, 1, last)
  Object.assign(ws.getCell(1, 1), { value: def.title })
  ws.getCell(1, 1).font = { name: 'Calibri', size: 15, bold: true, color: { argb: NAVY } }
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getRow(1).height = 26
  ws.mergeCells(2, 1, 2, last)
  ws.getCell(2, 1).value = `Давр: ${periodLabel}`
  ws.getCell(2, 1).font = { size: 11, italic: true, color: { argb: 'FF475569' } }
  ws.getCell(2, 1).alignment = { horizontal: 'center' }
  ws.mergeCells(3, 1, 3, last)
  ws.getCell(3, 1).value = `«Green Processing» · Тузилди: ${new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })}`
  ws.getCell(3, 1).font = { size: 9, color: { argb: 'FF94A3B8' } }
  ws.getCell(3, 1).alignment = { horizontal: 'center' }

  const head = ws.getRow(4)
  ;['№', ...cols.map((c) => c.label)].forEach((label, i) => {
    const cell = head.getCell(i + 1)
    cell.value = label
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    cell.border = border
  })
  head.height = 36

  rows.forEach((r, idx) => {
    const tone = def.tone?.(r) || 'normal'
    const fill = tone !== 'normal' ? FILL[tone] : idx % 2 ? FILL.zebra : null
    const row = ws.getRow(5 + idx)
    ;[String(idx + 1), ...cols.map((c) => c.value(r))].forEach((v, i) => {
      const cell = row.getCell(i + 1)
      cell.value = v
      cell.font = { size: 10, bold: i > 0 && tone === 'bad' && cols[i - 1].label === 'Хулоса' }
      cell.alignment = { vertical: 'top', wrapText: true, horizontal: i === 0 ? 'center' : cols[i - 1].align || 'left' }
      cell.border = border
      if (fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } }
    })
    // rough height for wrapped text so rows are readable without manual resizing
    const lines = Math.max(1, ...cols.map((c) => Math.ceil((c.value(r) || '').length / Math.max(6, c.width - 2))))
    row.height = Math.min(120, 16 * lines + 4)
  })
  if (rows.length === 0) {
    ws.mergeCells(5, 1, 5, last)
    ws.getCell(5, 1).value = 'Бу даврда ёзувлар йўқ'
    ws.getCell(5, 1).alignment = { horizontal: 'center' }
    ws.getCell(5, 1).font = { italic: true, color: { argb: 'FF64748B' } }
  }
  if (rows.length) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: last } }

  let y = 5 + Math.max(rows.length, 1) + 1
  ws.getCell(y, 2).value = `Жами: ${rows.length} та ёзув`
  ws.getCell(y, 2).font = { bold: true }
  const bad = rows.filter((r) => def.tone?.(r) === 'bad').length
  if (def.tone && bad) {
    ws.getCell(y, 4).value = def.id === 'medosmotr' ? `Қизил / муддати ўтган: ${bad}` : `Рад этилган / рухсат йўқ: ${bad}`
    ws.getCell(y, 4).font = { bold: true, color: { argb: 'FFB91C1C' } }
  }
  y += 2
  for (const sig of def.signatures) {
    ws.getCell(y, 2).value = `${sig}:`
    ws.mergeCells(y, 3, y, 4)
    ws.getCell(y, 3).border = { bottom: { style: 'thin', color: { argb: 'FF000000' } } }
    y += 2
  }
  return ws
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const role = session.role
    const sp = new URL(req.url).searchParams
    let period
    try {
      period = periodOf(sp)
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 400 })
    }

    const order = { orderBy: [{ date: 'asc' as const }, { orderNumber: 'asc' as const }, { id: 'asc' as const }] }
    const parts: Array<{ def: SanpinSheet; rows: any[] }> = []
    if (canUseKitchenJournals(role)) {
      parts.push({ def: SANPIN_SHEETS.brakerage, rows: await prisma.kitchenBrakerageLog.findMany({ where: period.where, ...order }) })
      parts.push({ def: SANPIN_SHEETS['food-sample'], rows: await prisma.dailyFoodSampleLog.findMany({ where: period.where, ...order }) })
    }
    if (canUseFirstAidJournal(role)) parts.push({ def: SANPIN_SHEETS['first-aid'], rows: await prisma.firstAidLog.findMany({ where: period.where, ...order }) })
    if (canUseDriverExamJournal(role)) parts.push({ def: SANPIN_SHEETS['drivers-medical'], rows: await prisma.driverTripExam.findMany({ where: period.where, ...order }) })
    if (canUseMedicalExams(role)) {
      await refreshMedicalExamStatuses(prisma)
      const rank: Record<string, number> = { EXPIRED: 0, RED: 1, YELLOW: 2, NO_DATE: 3, GREEN: 4 }
      const exams = await prisma.employeeMedicalExam.findMany({ orderBy: [{ nextExamDate: 'asc' }, { fullName: 'asc' }] })
      exams.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9))
      parts.push({ def: SANPIN_SHEETS.medosmotr, rows: exams })
    }
    if (!parts.length) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })

    const wb = new ExcelJS.Workbook()
    wb.creator = 'Green Processing ERP'
    wb.created = new Date()

    // contents sheet
    const toc = wb.addWorksheet('Мундарижа', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
    toc.columns = [{ width: 5 }, { width: 62 }, { width: 14 }]
    toc.mergeCells('A1:C1')
    toc.getCell('A1').value = 'СанПиН журналлари'
    toc.getCell('A1').font = { size: 16, bold: true, color: { argb: NAVY } }
    toc.mergeCells('A2:C2')
    toc.getCell('A2').value = `Давр: ${period.label} (медосмотр — жорий ҳолат)`
    toc.getCell('A2').font = { italic: true, color: { argb: 'FF475569' } }
    ;['№', 'Журнал', 'Ёзувлар'].forEach((v, i) => {
      const c = toc.getRow(4).getCell(i + 1)
      c.value = v
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }
      c.alignment = { horizontal: 'center' }
      c.border = border
    })
    parts.forEach((p, i) => {
      const row = toc.getRow(5 + i)
      row.getCell(1).value = i + 1
      row.getCell(2).value = { text: p.def.title, hyperlink: `#'${p.def.sheetName}'!A1` }
      row.getCell(2).font = { color: { argb: 'FF1D4ED8' }, underline: true }
      row.getCell(3).value = p.rows.length
      for (let c = 1; c <= 3; c++) {
        row.getCell(c).border = border
        row.getCell(c).alignment = { horizontal: c === 2 ? 'left' : 'center' }
      }
    })

    for (const p of parts) addJournalSheet(wb, p.def, p.rows, p.def.id === 'medosmotr' ? `${tashkentToday().split('-').reverse().join('.')} ҳолатига` : period.label)

    const focus = sp.get('focus')
    const focusIdx = parts.findIndex((p) => p.def.id === focus)
    if (focusIdx >= 0) wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: focusIdx + 1, visibility: 'visible' }]

    const buf = await wb.xlsx.writeBuffer()
    return new NextResponse(buf as ArrayBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="SanPiN_jurnallar_${period.file}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    return serverErrorResponse(error, 'SanPiN export error', 'Excel faylni tayyorlashda xatolik')
  }
}
