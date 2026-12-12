import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { loadChainSettings } from '@/lib/chainRead'
import { chainActiveOn, chainFieldOf } from '@/lib/chainControl'
import { toNum, sanitizeDayReport, computeDailyBrak } from '@/lib/shopReport'
import { readXlsx } from '@/lib/xlsxLite'
import { parseShopReportSheets, round2, validateParsedShopReport, type ParsedShopReport } from '@/lib/shopReportImportParse'

export const maxDuration = 300
import { recordImportAudit } from '@/lib/auditImport'
import { syncInventoryBatchesFromDailyBalances } from '@/lib/fifoSync'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { syncAllShopArrivalsToIncomingActs } from '@/lib/incoming-acts/autoAct'
import { assignMonthlyBatches } from '@/lib/batchNumbering'

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    
    // STRICT ADMIN-ONLY IMPORT RESTRICTION
    if (session.role !== 'ADMIN') {
      return NextResponse.json(
        {
          error:
            "Fayllarni import qilish faqat Tizim Administratoriga (ADMIN) ruxsat etilgan! Ma'lumotlar yaxlitligi va audit qoidalariga binoan hatto Direktor ham import qila olmaydi.",
        },
        { status: 403 }
      )
    }

    // Two forms:
    //  - JSON { parsed, reason, target, fileName, fileSize }: the browser has already read the workbook
    //    (large files: Vercel rejects request bodies over 4.5 MB)
    //  - multipart { file, reason, target }: the server reads the workbook
    let parsed: ParsedShopReport
    let reason = ''
    let target = ''
    let fileName = 'imported_file.xlsx'
    let fileSize: string | undefined
    if ((req.headers.get('content-type') || '').includes('application/json')) {
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object') return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 })
      const checked = validateParsedShopReport(body.parsed)
      if (typeof checked === 'string') return NextResponse.json({ error: checked }, { status: 400 })
      parsed = checked
      reason = String(body.reason || '').trim()
      target = String(body.target || '').trim()
      fileName = String(body.fileName || fileName).slice(0, 255)
      fileSize = body.fileSize ? String(body.fileSize).slice(0, 32) : undefined
    } else {
      const formData = await req.formData()
      const file = formData.get('file') as Blob | null
      if (!file) return NextResponse.json({ error: 'Excel fayl tanlanmadi' }, { status: 400 })
      reason = ((formData.get('reason') as string) || '').trim()
      target = ((formData.get('target') as string) || '').trim()
      fileName = (file as any)?.name || fileName
      fileSize = (file as any)?.size ? `${Math.round((file as any).size / 1024)} KB` : undefined
      try {
        parsed = parseShopReportSheets(await readXlsx(await file.arrayBuffer()))
      } catch (e: any) {
        return NextResponse.json({ error: `Excel faylni o'qib bo'lmadi: ${e?.message || e}` }, { status: 400 })
      }
    }
    target = target || 'Sex hisoboti va Omborxona'

    if (!reason || reason.length < 5) {
      return NextResponse.json(
        {
          error:
            'Import qilish sababi va asosi (kamida 5 ta belgi) kiritilishi shart! Ushbu izoh audit jurnali uchun saqlanadi.',
        },
        { status: 400 }
      )
    }

    const { arrivals, emptyArrivals, flatExpensesMap, gpMap, blocksMap } = parsed

    // On chain days the issues of the chain materials come from the warehouse documents, not from a file
    const warnings: string[] = []
    const chain = await loadChainSettings()
    for (const [d, flat] of Object.entries(flatExpensesMap)) {
      if (!chainActiveOn(chain, d)) continue
      const skipped = Object.keys(flat).filter((k) => chain.chainFields.includes(chainFieldOf(k) ?? '') || /^(кухня|ошхона)$/i.test(k.trim()))
      for (const k of skipped) delete flat[k]
      if (skipped.length) warnings.push(`${d}: ${skipped.join(', ')} — chiqim hujjatlaridan hisoblanadi, fayldagi miqdor olinmadi`)
    }
    if (!arrivals.length && !emptyArrivals.length && !Object.keys(flatExpensesMap).length && !Object.keys(gpMap).length && !Object.keys(blocksMap).length) {
      return NextResponse.json(
        { error: "Faylda kirim (ПРИХОД: Дата / Номенклатура / Количество), rasxod yoki sex hisoboti jadvali topilmadi" },
        { status: 400 }
      )
    }

    // 5. Save to DB with Smart Deduplication & Authoritative Balance Sync
    let importedDaysCount = 0
    let updatedDaysCount = 0
    let newArrivalsCount = 0
    let updatedArrivalsCount = 0

    // Save Arrivals:
    if (arrivals.length > 0) {
      const exactBatchKey = (a: any) =>
        [
          a.date,
          (a.nomenclature || '').trim().toLowerCase(),
          (a.supplier || '').trim().toLowerCase(),
          (a.batch || '').trim().toLowerCase(),
        ].join('|')

      const looseQtyKey = (a: any) =>
        [
          a.date,
          (a.nomenclature || '').trim().toLowerCase(),
          (a.supplier || '').trim().toLowerCase(),
          round2(Number(a.quantity) || 0),
        ].join('|')

      const existingArrivals = await prisma.shopArrival.findMany({
        orderBy: { id: 'asc' },
      })

      const exactMap = new Map<string, (typeof existingArrivals)[0][]>()
      const looseMap = new Map<string, (typeof existingArrivals)[0][]>()

      existingArrivals.forEach((a) => {
        const ek = exactBatchKey(a)
        const eList = exactMap.get(ek) || []
        eList.push(a)
        exactMap.set(ek, eList)

        const lk = looseQtyKey(a)
        const lList = looseMap.get(lk) || []
        lList.push(a)
        looseMap.set(lk, lList)
      })

      const toInsert: any[] = []
      const consumedIds = new Set<number>()

      for (const a of arrivals) {
        if (!a.nomenclature || a.quantity <= 0) continue
        const ek = exactBatchKey(a)
        let matches = (exactMap.get(ek) || []).filter((m) => !consumedIds.has(m.id))

        // Fallback: if batch in Excel was empty (while DB previously auto-assigned a batch number),
        // match by (date, nomenclature, supplier, quantity) so we never create duplicate clones!
        if (matches.length === 0) {
          const lk = looseQtyKey(a)
          matches = (looseMap.get(lk) || []).filter((m) => !consumedIds.has(m.id))
        }

        if (matches.length > 0) {
          const match = matches[0]
          consumedIds.add(match.id)
          const needQtyUpdate = Math.abs(match.quantity - a.quantity) > 0.001
          const needBatchUpdate = a.batch && String(a.batch).trim() !== '' && match.batch !== String(a.batch).trim()
          if (needQtyUpdate || needBatchUpdate) {
            await prisma.shopArrival.update({
              where: { id: match.id },
              data: {
                quantity: a.quantity,
                ...(needBatchUpdate ? { batch: String(a.batch).trim() } : {}),
              },
            })
            updatedArrivalsCount++
          }
        } else {
          toInsert.push(a)
        }
      }

      if (toInsert.length > 0) {
        // a row without a batch gets the product's next number of that month (1 on a new month),
        // continuing from the numbers already in the database
        const batches = assignMonthlyBatches(existingArrivals, toInsert)
        toInsert.forEach((item, i) => { item.batch = batches[i] || null })

        for (let idx = 0; idx < toInsert.length; idx += 200) {
          const batch = toInsert.slice(idx, idx + 200)
          await prisma.shopArrival.createMany({ data: batch })
        }
        newArrivalsCount = toInsert.length
      }
    }

    // Zero out phantom records where cells were cleared in the uploaded file
    if (emptyArrivals.length > 0) {
      for (const ea of emptyArrivals) {
        const sup = (ea.supplier || '').trim()
        await prisma.shopArrival.updateMany({
          where: {
            date: ea.date,
            nomenclature: { equals: ea.nomenclature, mode: 'insensitive' },
            ...(sup ? { supplier: { equals: sup, mode: 'insensitive' } } : {}),
            quantity: { gt: 0 },
          },
          data: { quantity: 0 },
        })
      }
    }

    // Collect all dates that have data
    const allDates = new Set([
      ...Object.keys(flatExpensesMap),
      ...Object.keys(gpMap),
      ...Object.keys(blocksMap),
    ])

    const nowIso = new Date().toISOString()

    for (const dateStr of allDates) {
      const flat = flatExpensesMap[dateStr] || {}
      const gp = gpMap[dateStr] || {}
      const block = blocksMap[dateStr]

      const hasFlat = Object.keys(flat).length > 0
      const hasGP = Object.keys(gp).length > 0
      const hasBlockBalances =
        !!block?.balances &&
        (Object.keys(block.balances.start || {}).length > 0 ||
          Object.keys(block.balances.end || {}).length > 0 ||
          Object.keys(block.balances.income || {}).length > 0 ||
          Object.keys(block.balances.expense || {}).length > 0)
      const hasBlock =
        !!block &&
        (Object.keys(block.matrix || {}).length > 0 ||
          Object.keys(block.outputs || {}).length > 0 ||
          hasBlockBalances)

      if (!hasFlat && !hasGP && !hasBlock) continue

      const existing = await prisma.shopExpense.findUnique({ where: { date: dateStr } })

      if (existing) {
        const existingMaterials = (existing.materials || {}) as Record<string, any>
        const mergedMaterials: Record<string, any> = { ...existingMaterials }

        for (const [k, v] of Object.entries(flat)) {
          const num = round2(toNum(v))
          if (num > 0) {
            mergedMaterials[k] = num
          }
        }

        const existingOutputs = (existing.outputs || {}) as Record<string, any>
        const mergedOutputs: Record<string, any> = { ...existingOutputs }

        for (const [k, v] of Object.entries(gp)) {
          const num = round2(toNum(v))
          if (num > 0) {
            const curItem = mergedOutputs[k]
            if (typeof curItem === 'object' && curItem !== null) {
              mergedOutputs[k] = { ...curItem, kg: num }
            } else {
              mergedOutputs[k] = { kg: num }
            }
          }
        }

        if (hasBlock && block.outputs) {
          for (const [k, v] of Object.entries(block.outputs as Record<string, any>)) {
            const curItem = mergedOutputs[k]
            mergedOutputs[k] = { ...(typeof curItem === 'object' ? curItem : {}), ...v }
          }
        }

        const existingMatrix = (existing.matrix || {}) as Record<string, any>
        const mergedMatrix: Record<string, any> = { ...existingMatrix }
        if (hasBlock && block.matrix) {
          for (const [rawName, colMap] of Object.entries(block.matrix as Record<string, any>)) {
            mergedMatrix[rawName] = mergedMatrix[rawName] || {}
            for (const [colName, val] of Object.entries(colMap as Record<string, any>)) {
              const vNum = round2(toNum(val))
              if (vNum > 0) {
                mergedMatrix[rawName][colName] = vNum
              }
            }
          }
        }

        const existingBalances = ((existing.balances as any) || {}) as Record<string, any>
        const mergedBalances: Record<string, any> = { ...existingBalances }

        if (hasBlockBalances) {
          mergedBalances.start = block.balances.start
          mergedBalances.income = block.balances.income
          mergedBalances.expense = block.balances.expense
          mergedBalances.end = block.balances.end

          const cleanReport = sanitizeDayReport({
            matrix: mergedMatrix,
            outputs: mergedOutputs,
            balances: block.balances,
            updatedAt: nowIso,
            updatedBy: session.name || 'Excel Import',
            isAutoGenerated: false,
            isUnfilled: false,
            status: 'completed',
          })
          // Ensure zero closing balances (like lemon = 0, cucumber = 0) are kept in end balances
          cleanReport.balances.end = { ...(cleanReport.balances.end || {}), ...block.balances.end }
          mergedBalances.report = cleanReport
        }

        await prisma.shopExpense.update({
          where: { date: dateStr },
          data: {
            materials: mergedMaterials,
            outputs: mergedOutputs,
            matrix: mergedMatrix,
            balances: mergedBalances,
          },
        })
        updatedDaysCount++
      } else {
        const initialOutputs: Record<string, any> = {}
        for (const [k, v] of Object.entries(gp)) {
          if (round2(toNum(v)) > 0) initialOutputs[k] = { kg: round2(toNum(v)) }
        }
        if (hasBlock && block.outputs) {
          for (const [k, v] of Object.entries(block.outputs as Record<string, any>)) {
            initialOutputs[k] = { ...(typeof initialOutputs[k] === 'object' ? initialOutputs[k] : {}), ...v }
          }
        }

        const initialMatrix = hasBlock ? block.matrix : {}
        const initialBalances: Record<string, any> = {}

        if (hasBlockBalances) {
          initialBalances.start = block.balances.start
          initialBalances.income = block.balances.income
          initialBalances.expense = block.balances.expense
          initialBalances.end = block.balances.end

          const cleanReport = sanitizeDayReport({
            matrix: initialMatrix,
            outputs: initialOutputs,
            balances: block.balances,
            updatedAt: nowIso,
            updatedBy: session.name || 'Excel Import',
            isAutoGenerated: false,
            isUnfilled: false,
            status: 'completed',
          })
          cleanReport.balances.end = { ...(cleanReport.balances.end || {}), ...block.balances.end }
          initialBalances.report = cleanReport
        }

        await prisma.shopExpense.create({
          data: {
            date: dateStr,
            materials: flat,
            outputs: initialOutputs,
            matrix: initialMatrix,
            balances: initialBalances,
          },
        })
        importedDaysCount++
      }
    }

    // Sync Warehouse InventoryBatches & Supply caches immediately after import
    await syncInventoryBatchesFromDailyBalances().catch((err) =>
      console.error('FIFO sync after import error:', err)
    )
    try {
      invalidateSupplyDashboardCache()
    } catch {}

    if (newArrivalsCount > 0 || updatedArrivalsCount > 0) {
      syncAllShopArrivalsToIncomingActs().catch((e) =>
        console.error('Auto sync acts from imported arrivals error:', e)
      )
    }

    // Daily brak of the imported days (raw material used − finished product, per product), calculated from
    // the same cells the director panel reads, so the admin sees what the file contributes.
    const brakByProduct: Record<string, number> = {}
    let brakDays = 0
    let brakKg = 0
    for (const d of new Set([...Object.keys(blocksMap), ...Object.keys(flatExpensesMap)])) {
      const dayBrak = computeDailyBrak({
        matrix: blocksMap[d]?.matrix,
        outputs: { ...(gpMap[d] || {}), ...(blocksMap[d]?.outputs || {}) },
        materials: flatExpensesMap[d],
      })
      if (!dayBrak.length) continue
      brakDays++
      for (const b of dayBrak) {
        brakKg += b.brakKg
        brakByProduct[b.name] = Math.round(((brakByProduct[b.name] || 0) + b.brakKg) * 100) / 100
      }
    }

    const sortedDates = parsed.dates
    const latestDate = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : ''
    const latestMonth = latestDate ? latestDate.slice(0, 7) : ''
    const monthsFound = Array.from(new Set(sortedDates.map((d) => d.slice(0, 7)))).sort()

    // Record Audit Trail
    const totalRecordsAffected = newArrivalsCount + updatedArrivalsCount + importedDaysCount + updatedDaysCount
    await recordImportAudit({
      adminId: session.id,
      adminName: session.name || 'Administrator',
      adminRole: session.role,
      target,
      fileName,
      fileSize,
      reason,
      recordsCount: totalRecordsAffected,
      status: 'SUCCESS',
      details: `Yangi kirimlar: +${newArrivalsCount}, yangilangan kirimlar: ${updatedArrivalsCount}, yangi sex kunlari: +${importedDaysCount}, yangilangan sex kunlari: ${updatedDaysCount}`,
    })

    return NextResponse.json({
      success: true,
      importedDaysCount,
      updatedDaysCount,
      arrivalsCount: newArrivalsCount,
      updatedArrivalsCount,
      totalArrivalsInFile: arrivals.length,
      totalGPDates: Object.keys(gpMap).length,
      brak: { days: brakDays, totalKg: Math.round(brakKg * 10) / 10, byProduct: brakByProduct },
      latestDate,
      latestMonth,
      monthsFound,
      warnings,
    })
  } catch (error: any) {
    console.error('Shop report import error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
