import { NextRequest, NextResponse } from 'next/server'
import ExcelJS from 'exceljs'
import { sumKnown } from '@/lib/inventoryReport'
import { loadInventoryDynamics } from '@/lib/inventoryDynamics'
import { getSession } from '@/app/actions/auth'
import { loadInventoryReport, inventoryTable } from '@/lib/inventoryReportService'
import { ReportInputError, resolveReportPeriod } from '@/lib/reportPeriod'
import {
  translateProductName,
  translateUnit,
  translateMonthName,
  translateTableTitle,
  translateNoteText
} from '@/lib/directorLocalization'
import { matchesMultilingualSearch, resolveLocalizedProductName } from '@/lib/productI18n'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || !['DIRECTOR', 'ADMIN'].includes(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { searchParams } = new URL(req.url)
    const exportType = searchParams.get('type') || 'balance'
    const tableId = searchParams.get('id') || ''
    const tab = searchParams.get('tab') || 'expense'
    const period = searchParams.get('period') || 'week'
    const mode = searchParams.get('mode') || 'sum'
    const lang = searchParams.get('lang') || 'uz'

    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Green Processing ERP'
    workbook.created = new Date()

    if (exportType === 'balance') {
      // 1. Export Daily Stock Balance Ledger Table
      const parts = tableId.split('_')
      const from = searchParams.get('from') || (parts[0] === 'all' ? '' : parts[0])
      const to = searchParams.get('to') || (parts[0] === 'all' ? '' : parts[1] || parts[0])
      const report = await loadInventoryReport(resolveReportPeriod({ from, to, period: tableId === 'all' ? 'all' : searchParams.get('period') || 'all' }))
      const currentTable = inventoryTable(report)
      const search = (searchParams.get('search') || '').trim().toLowerCase()
      if (currentTable && search) {
        currentTable.items = currentTable.items.filter(i => matchesMultilingualSearch({ productId: i.productId, name: i.name, canonicalId: i.canonicalId }, search))
        currentTable.grandTotalSum = currentTable.items.length && currentTable.items.every(i => ['VERIFIED', 'CALCULATED'].includes(i.dataStatus)) ? sumKnown(currentTable.items.map(i => i.sum)) : null
      }

      if (!currentTable) {
        return NextResponse.json({ error: 'Table not found' }, { status: 404 })
      }

      const rawTitle = currentTable.title || 'Остатки'
      const displayTitle = translateTableTitle(rawTitle, lang)
      const sheetTitle = displayTitle.replace(/[:\/\\?*\[\]]/g, '_').slice(0, 31)
      const worksheet = workbook.addWorksheet(sheetTitle, {
        views: [{ showGridLines: true }]
      })

      // Column widths
      worksheet.columns = [
        { key: 'num', width: 6 },
        { key: 'name', width: 26 },
        { key: 'unit', width: 14 },
        { key: 'price', width: 14 },
        { key: 'startStock', width: 16 },
        { key: 'inflow', width: 14 },
        { key: 'outflow', width: 14 },
        { key: 'kitchen', width: 18 },
        { key: 'endStock', width: 16 },
        { key: 'weeklyAvg', width: 22 },
        { key: 'weeksRem', width: 22 },
        { key: 'sum', width: 20 },
        { key: 'dataStatus', width: 24 },
      ]

      // Title row
      const titleRow = worksheet.addRow([displayTitle])
      titleRow.font = { bold: true, size: 12, color: { argb: 'FF000000' } }
      titleRow.height = 24
      worksheet.addRow([]) // empty row

      // Header row
      const headers = lang === 'ru'
        ? [
            '№',
            'Наименование',
            'Единица измерения',
            'Цена',
            'Остаток (нач)',
            'Приход',
            'Расход',
            'Передача в кухню',
            'Остаток (кон)',
            'Средний расход в неделю',
            'На сколько недель хватит',
            'Сумма',
            'Статус данных'
          ]
        : lang === 'en'
          ? [
              '№',
              'Product name',
              'Unit',
              'Unit cost',
              'Opening stock',
              'Inflow',
              'Outflow',
              'To kitchen',
              'Closing stock',
              'Weekly avg consumption',
              'Coverage (weeks)',
              'Value (UZS)',
              'Data status'
            ]
          : [
              '№',
              'Mahsulot nomi',
              "O'lchov birligi",
              'Narxi',
              "Boshlang'ich qoldiq",
              'Kirim',
              'Chiqim',
              'Oshxonaga berilgan',
              'Yakuniy qoldiq',
              "O'rtacha haftalik sarf",
              'Necha haftaga yetadi',
              "Summa (so'm)",
              "Ma'lumot holati"
            ]

      const headerRow = worksheet.addRow(headers)
      headerRow.height = 28
      headerRow.font = { bold: true, size: 10, color: { argb: 'FF000000' } }
      headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }

      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFFF00' } // Yellow
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } }
        }
      })

      // Items
      const items: any[] = currentTable.items || []
      items.forEach((item, idx) => {
        const isHighlight = item.isHighlight || item.name.toLowerCase() === 'всего'
        const hasKitchen = item.kitchenTransfer !== null && item.kitchenTransfer > 0

        let weeksVal: any = item.weeksRemaining
        if (
          weeksVal === '#DIV/0!' ||
          weeksVal === '#VALUE!' ||
          weeksVal === '-' ||
          weeksVal === null ||
          weeksVal === undefined ||
          String(weeksVal).includes('#DIV')
        ) {
          weeksVal = '-'
        } else if (typeof weeksVal === 'number') {
          weeksVal = Number(weeksVal.toFixed(2))
        }

        const localizedProductName = resolveLocalizedProductName({ productId: item.productId, rawName: item.name, lang })
        const localizedUnit = translateUnit(item.unit, lang)

        const row = worksheet.addRow([
          isHighlight ? '' : idx + 1,
          localizedProductName,
          localizedUnit,
          item.price ?? 'Ma’lumot yetarli emas',
          item.startStock ?? 'Ma’lumot yetarli emas',
          item.inflow ?? 'Ma’lumot yetarli emas',
          item.outflow ?? 'Ma’lumot yetarli emas',
          item.kitchenTransfer ?? 'Ma’lumot yetarli emas',
          item.endStock ?? 'Ma’lumot yetarli emas',
          item.weeklyAvg ?? 'Ma’lumot yetarli emas',
          weeksVal,
          item.sum ?? 'Ma’lumot yetarli emas',
          item.dataStatus
        ])

        row.height = 20
        row.alignment = { vertical: 'middle' }

        row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }
        row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' }
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' }
        row.getCell(4).numFmt = '#,##0.00'
        row.getCell(5).numFmt = '#,##0.00'
        if (item.inflow && item.inflow > 0) row.getCell(6).numFmt = '#,##0.00'
        if (item.outflow && item.outflow > 0) row.getCell(7).numFmt = '#,##0.00'
        if (hasKitchen) {
          row.getCell(8).numFmt = '#,##0.00'
          row.getCell(8).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFFFF99' }
          }
        }
        row.getCell(9).numFmt = '#,##0.00'
        row.getCell(9).font = { bold: true }
        row.getCell(10).numFmt = '#,##0.0'
        if (typeof weeksVal === 'number') {
          row.getCell(11).numFmt = '0.00'
          row.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' }
        } else {
          row.getCell(11).alignment = { horizontal: 'center', vertical: 'middle' }
        }
        row.getCell(12).numFmt = '#,##0.00'
        row.getCell(12).font = { bold: true }

        if (isHighlight) {
          row.eachCell((cell) => {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFD9EAD3' }
            }
            cell.font = { bold: true }
          })
        }

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
            left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
            bottom: { style: isHighlight ? 'double' : 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
          }
        })
      })

      // Unit-separated Totals Rows (Never mix kg, dona, litr)
      const uniqueUnits = [...new Set(items.map(i => i.unit || 'kg'))].sort()
      for (const u of uniqueUnits) {
        const unitItems = items.filter(i => (i.unit || 'kg') === u)
        const uSum = (fn: (i: any) => number | null | undefined) => sumKnown(unitItems.map(fn)) ?? 'Ma’lumot yetarli emas'
        const uRow = worksheet.addRow([
          'Σ',
          lang === 'ru' ? `ИТОГО (${translateUnit(u, lang)})` : lang === 'en' ? `TOTAL (${translateUnit(u, lang)})` : `JAMI (${translateUnit(u, lang)})`,
          translateUnit(u, lang),
          '',
          uSum(i => i.startStock),
          uSum(i => i.inflow),
          uSum(i => i.outflow),
          uSum(i => i.kitchenTransfer),
          uSum(i => i.endStock),
          '',
          '',
          sumKnown(unitItems.map(i => i.sum)) ?? 'Ma’lumot yetarli emas',
        ])
        uRow.font = { bold: true, size: 10 }
      }

      // Grand Total Row
      const grandTotal = currentTable.grandTotalSum ?? 'Ma’lumot yetarli emas'
      const totalRow = worksheet.addRow([
        'Σ',
        lang === 'ru' ? 'ИТОГО (финансы)' : lang === 'en' ? 'GRAND TOTAL (UZS)' : 'JAMI (moliyaviy)',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        grandTotal
      ])
      totalRow.height = 24
      totalRow.font = { bold: true, size: 11, color: { argb: 'FF000000' } }
      totalRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }
      totalRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' }
      totalRow.getCell(12).numFmt = '#,##0.00'
      totalRow.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' }

      totalRow.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
          bottom: { style: 'double', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
        }
      })

      // Notes
      if (currentTable.notes && currentTable.notes.length > 0) {
        worksheet.addRow([])
        const notesHeader = worksheet.addRow([lang === 'ru' ? 'Примечание:' : 'Izohlar:'])
        notesHeader.font = { bold: true, size: 10 }
        currentTable.notes.forEach((note: string) => {
          const noteRow = worksheet.addRow(['', translateNoteText(note, lang)])
          noteRow.font = { italic: true, size: 9, color: { argb: 'FF333333' } }
        })
      }

      const buffer = await workbook.xlsx.writeBuffer()
      const prefix = lang === 'ru' ? 'Информация_по_запасам' : 'Zaxiralar_balansi'
      const fileName = `${prefix}_${currentTable.id}.xlsx`

      return new Response(buffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`
        }
      })
    } else {
      // 2. Export Dynamics Table (Expense, GP, Waste)
      const dynData = await loadInventoryDynamics(resolveReportPeriod({ from: searchParams.get('from'), to: searchParams.get('to'), period: searchParams.get('period') }))
      if (!dynData.hasData) return NextResponse.json({ error: 'Tanlangan davr uchun real operatsiyalar mavjud emas' }, { status: 404 })

      const isWeekly = period === 'week'
      const activePeriods: string[] = isWeekly && dynData.weekly?.periods
        ? dynData.weekly.periods
        : (dynData.months || [])

      let dataset: any[] = []
      let tabTitle = lang === 'ru' ? 'Динамика' : 'Dinamika'

      if (isWeekly && dynData.weekly) {
        if (tab === 'expense') {
          dataset = mode === 'sum' ? dynData.weekly.expenseSum : dynData.weekly.expenseKg
          tabTitle = mode === 'sum'
            ? (lang === 'ru' ? 'Расход со склада (сум)' : "Xomashyo chiqimi (so'm)")
            : (lang === 'ru' ? 'Расход со склада (кг)' : 'Xomashyo chiqimi (kg)')
        } else if (tab === 'gp') {
          dataset = dynData.weekly.gpKg
          tabTitle = lang === 'ru' ? 'Производство ГП (кг)' : 'Tayyor mahsulot (kg)'
        } else if (tab === 'waste') {
          dataset = dynData.weekly.wastePercent
          tabTitle = lang === 'ru' ? 'Отход продукции (%)' : 'Mahsulot chiqindisi (%)'
        }
      } else {
        if (tab === 'expense') {
          dataset = mode === 'sum' ? dynData.expenseSum : dynData.expenseKg
          tabTitle = mode === 'sum'
            ? (lang === 'ru' ? 'Расход со склада (сум)' : "Xomashyo chiqimi (so'm)")
            : (lang === 'ru' ? 'Расход со склада (кг)' : 'Xomashyo chiqimi (kg)')
        } else if (tab === 'gp') {
          dataset = dynData.gpKg
          tabTitle = lang === 'ru' ? 'Производство ГП (кг)' : 'Tayyor mahsulot (kg)'
        } else if (tab === 'waste') {
          dataset = dynData.wastePercent
          tabTitle = lang === 'ru' ? 'Отход продукции (%)' : 'Mahsulot chiqindisi (%)'
        }
      }

      const search = (searchParams.get('search') || '').trim().toLowerCase()
      if (search) dataset = dataset.filter(item => `${item.name} ${translateProductName(item.name, lang)}`.toLowerCase().includes(search))
      const worksheet = workbook.addWorksheet(tabTitle.slice(0, 31), {
        views: [{ showGridLines: true }]
      })

      // Columns
      const cols: any[] = [
        { key: 'num', width: 6 },
        { key: 'name', width: 26 },
        { key: 'unit', width: 14 }
      ]
      activePeriods.forEach((p, idx) => {
        cols.push({ key: `p_${idx}`, width: 15 })
      })
      cols.push({ key: 'total', width: 18 })
      worksheet.columns = cols

      // Title
      const titleRow = worksheet.addRow([tabTitle])
      titleRow.font = { bold: true, size: 12 }
      titleRow.height = 24
      worksheet.addRow([])

      // Header row
      const periodHeaders = isWeekly
        ? activePeriods.map((_, i) => lang === 'ru' ? `H-${i + 1}` : `${i + 1}-h`)
        : activePeriods.map(p => translateMonthName(p, lang))

      const headers = [
        '№',
        lang === 'ru' ? 'Наименование' : 'Mahsulot nomi',
        lang === 'ru' ? 'Ед. изм.' : "O'lchov birligi",
        ...periodHeaders,
        lang === 'ru' ? 'Итого' : 'Jami'
      ]
      const headerRow = worksheet.addRow(headers)
      headerRow.height = 28
      headerRow.font = { bold: true, size: 10, color: { argb: 'FF000000' } }
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' }

      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFFF00' }
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } }
        }
      })

      // Data Rows
      dataset.forEach((item, idx) => {
        const isTotalRow = item.name.toLowerCase() === 'всего' || item.name.toLowerCase().includes('всего')
        const isGrandTotal = item.name.toLowerCase().includes('итого')
        const rawVals = isWeekly ? (item.weekly || []) : (item.monthly || []).slice(0, 10)

        const rawUnit = item.unit || (tab === 'waste' ? '%' : mode === 'sum' ? 'сум' : 'кг')
        const localizedProductName = translateProductName(item.name, lang)
        const localizedUnit = translateUnit(rawUnit, lang)

        const rowData = [
          isTotalRow || isGrandTotal ? '' : idx + 1,
          localizedProductName,
          localizedUnit,
          ...rawVals.map((v: any) => (v !== null && v !== undefined && !isNaN(v) ? v : '')),
          item.total !== null && item.total !== undefined ? item.total : ''
        ]

        const row = worksheet.addRow(rowData)
        row.height = 20
        row.alignment = { vertical: 'middle' }

        row.getCell(1).alignment = { horizontal: 'center' }
        row.getCell(2).alignment = { horizontal: 'left' }
        row.getCell(3).alignment = { horizontal: 'center' }

        for (let c = 4; c <= row.cellCount; c++) {
          const cell = row.getCell(c)
          cell.alignment = { horizontal: 'right', vertical: 'middle' }
          if (tab === 'waste') {
            cell.numFmt = '0.0"%"'
          } else if (tab === 'expense' && mode === 'sum') {
            cell.numFmt = '#,##0'
          } else {
            cell.numFmt = '#,##0.00'
          }
        }

        if (isTotalRow) {
          row.eachCell((cell) => {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFD9EAD3' }
            }
            cell.font = { bold: true }
          })
        } else if (isGrandTotal) {
          row.eachCell((cell) => {
            cell.font = { bold: true, size: 11 }
          })
        }

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
            left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
            bottom: { style: isTotalRow || isGrandTotal ? 'double' : 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
          }
        })
      })

      const buffer = await workbook.xlsx.writeBuffer()
      const prefix = lang === 'ru' ? 'Информация' : 'Dinamika'
      const fileName = `${prefix}_${tab}_${period}.xlsx`

      return new Response(buffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`
        }
      })
    }
  } catch (err: any) {
    if (err instanceof ReportInputError) return NextResponse.json({ error: err.message }, { status: 400 })
    console.error('Excel Export Error:', err)
    return NextResponse.json({ error: err.message || 'Export failed' }, { status: 500 })
  }
}
