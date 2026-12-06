'use client'

/**
 * Production report import from the browser: the workbook is read here and only the extracted rows are
 * sent (a few hundred KB instead of a multi-megabyte file, which Vercel would reject above 4.5 MB).
 */
import { readXlsx } from '@/lib/xlsxLite'
import { parseShopReportSheets } from '@/lib/shopReportImportParse'

export const SHOP_REPORT_IMPORT_ENDPOINT = '/api/shop-report/import'

export async function importShopReportFile(file: File, opts: { reason: string; target: string }) {
  if (!/\.xlsx$/i.test(file.name)) {
    throw new Error("Faqat .xlsx formatidagi Excel fayl qabul qilinadi (eski .xls faylni Excelda .xlsx qilib saqlang)")
  }
  let parsed
  try {
    parsed = parseShopReportSheets(await readXlsx(await file.arrayBuffer()))
  } catch (e: any) {
    throw new Error(`Excel faylni o'qib bo'lmadi: ${e?.message || e}`)
  }
  const res = await fetch(SHOP_REPORT_IMPORT_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      parsed,
      reason: opts.reason,
      target: opts.target,
      fileName: file.name,
      fileSize: `${Math.round(file.size / 1024)} KB`,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.error) throw new Error(data?.error || `Import xatosi (HTTP ${res.status})`)
  return data
}
