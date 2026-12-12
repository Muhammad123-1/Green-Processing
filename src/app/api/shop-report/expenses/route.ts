import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { applyExpenseRow, isDateStr, readExpenseRow } from '@/lib/shopReport'
import { checkEditPermission, isAfterShiftHours } from '@/lib/auditRules'
import { recordShiftEditAudit } from '@/lib/auditImport'
import { syncInventoryBatchesFromDailyBalances } from '@/lib/fifoSync'
import { invalidateSupplyDashboardCache } from '@/lib/supplyDashboardCache'
import { autoSyncShopReportForDates } from '@/lib/shopReportSync'
import { handedOverSince } from '@/lib/planIssue'
import { ChainError, loadChainSettings, lockExpenseDay, recomputeChainExpense, withoutChainEdits } from '@/lib/chainControlService'

export const dynamic = 'force-dynamic'

/**
 * Save edited / newly added "Расход" rows (one row per date).
 * Body: { rows: [{ date, editReason?, loadedAt?, ...materials }] } (loadedAt: the row's updatedAt when the page was opened)
 * 
 * Strict Enterprise Audit Rules:
 * - Non-admins can only edit existing expense records within 24 hours of creation
 *   and during the 17:00 to 09:00 shift window.
 * - After 24 hours, ONLY ADMIN and DIRECTOR can edit.
 * - Edits to existing records require a mandatory editReason.
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const normRole = String(session.role || '').toUpperCase().trim()
    if (normRole === 'SUPPLY' || normRole === 'QUALITY_CONTROL') {
      return NextResponse.json(
        { error: "Sifat nazoratchisi (QC) va Ta'minotchi uchun ushbu bo'lim faqat ko'rish rejimida. Tahrirlash huquqi yo'q." },
        { status: 403 }
      )
    }

    const body = await req.json()
    const rows: any[] = Array.isArray(body?.rows) ? body.rows : []
    if (rows.length === 0) return NextResponse.json({ success: true, saved: 0 })

    const invalid = rows.filter((r) => !isDateStr(r?.date))
    if (invalid.length > 0) {
      return NextResponse.json(
        { error: `Sana noto'g'ri yoki kiritilmagan (${invalid.length} ta qator)` },
        { status: 400 }
      )
    }

    // If the same date appears twice, the last edited row wins
    const byDate = new Map<string, any>()
    rows.forEach((r) => byDate.set(r.date, r))

    const now = new Date()
    let saved = 0

    const chain = await loadChainSettings()

    await prisma.$transaction(
      async (tx) => {
        for (const [date, typed] of byDate) {
          await lockExpenseDay(tx, date)
          const existing = await tx.shopExpense.findUnique({ where: { date } })
          if (handedOverSince(existing?.balances, typed.loadedAt)) {
            throw new ChainError(`${date}: shu vaqtda kunlik rejadan sexga mahsulot berilgan yoki sex uni rad etgan. Sahifani yangilab, keyin saqlang — aks holda miqdor noto'g'ri bo'lib qoladi`, 409)
          }
          const row = withoutChainEdits(typed, existing ? readExpenseRow(existing as any) : {}, date, chain, 'SHOP')
          const materials = applyExpenseRow(existing?.materials, row)
          const prevBalances = ((existing?.balances as any) || {}) as Record<string, any>

          if (existing) {
            // Check edit permissions
            const perm = checkEditPermission({
              role: session.role,
              createdAt: existing.createdAt,
              now,
            })

            if (!perm.allowed) {
              throw new Error(`[Chiqim - Sana: ${date}]: ${perm.reason}`)
            }

            // Check if materials actually changed
            const isChanged = JSON.stringify(materials) !== JSON.stringify(existing.materials || {})

            let isEdited = existing.isEdited
            let editReason = existing.editReason
            let editedAt = existing.editedAt
            let editedBy = existing.editedBy

            const isAfter17 = isAfterShiftHours(now)
            if (isChanged) {
              const reason = String(row.editReason ?? '').trim()
              if (isAfter17 && (!reason || reason.length < 10) && session.role !== 'ADMIN') {
                throw new Error(
                  `${date} sanadagi Chiqim soat 17:00 dan keyin o'zgartirilmoqda. Kamida 10 ta belgidan iborat rasmiy sabab (izoh) kiritish majburiy!`
                )
              }
              if (!reason && !existing.editReason) {
                throw new Error(
                  `${date} sanadagi Chiqim (Расход) ma'lumotlari o'zgartirilmoqda. O'zgartirish sababini ko'rsatish majburiy!`
                )
              }
              if (reason) {
                isEdited = true
                editReason = reason
                editedAt = now
                editedBy = session.name || session.role || 'Foydalanuvchi'

                await recordShiftEditAudit({
                  userId: session.id,
                  userName: session.name || session.role || 'Omborchi',
                  userRole: session.role || 'WAREHOUSE',
                  date,
                  target: 'CHIQIM',
                  targetTitle: 'Chiqimlar Jurnali (Outbound / Rashod)',
                  reason,
                  details: `${date} sanasidagi chiqim ma'lumotlari yangilandi`,
                  isAfter17,
                })
              }
            }

            const balances = {
              ...prevBalances,
              expenseMeta: { updatedBy: session.name, updatedAt: now.toISOString() },
            }

            await tx.shopExpense.update({
              where: { date },
              data: {
                materials,
                balances,
                isEdited,
                editReason,
                editedAt,
                editedBy,
              },
            })
          } else {
            // New record for this date
            const balances = {
              ...prevBalances,
              expenseMeta: { updatedBy: session.name, updatedAt: now.toISOString() },
            }

            await tx.shopExpense.create({
              data: {
                date,
                materials,
                balances,
                isEdited: false,
              },
            })
          }
          await recomputeChainExpense(date, tx, chain)
          saved++
        }
      },
      { timeout: 60000, maxWait: 10000 }
    )

    if (saved > 0) {
      await syncInventoryBatchesFromDailyBalances().catch((e) => console.error('FIFO sync after expenses save error:', e))
      try {
        invalidateSupplyDashboardCache()
      } catch {}

      // AUTO-SYNC into Sex Hisoboti (Daily Workshop Report Archive: Kirim, Chiqim, Ortib qolgan qoldiqlar)
      const affectedDates = Array.from(byDate.keys())
      await autoSyncShopReportForDates(affectedDates).catch((err) =>
        console.error('Error auto-syncing shop report after expenses save:', err)
      )
    }

    return NextResponse.json({ success: true, saved })
  } catch (error: any) {
    console.error('Shop expenses save error:', error)
    return NextResponse.json({ error: error.message }, { status: error instanceof ChainError ? error.status : 400 })
  }
}

/**
 * Delete expense record for a date.
 * Strictly restricted to ADMIN or DIRECTOR only.
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const isAdmin = session.role === 'ADMIN' || session.role === 'DIRECTOR'
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Chiqim ma'lumotlarini o'chirish taqiqlangan! Faqat Administrator o'chirish huquqiga ega." },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(req.url)
    const date = searchParams.get('date')
    if (!date) return NextResponse.json({ error: "Sana ko'rsatilmagan" }, { status: 400 })

    // what the warehouse documents say stays: only the hand-typed part can be deleted
    const chain = await loadChainSettings()
    await prisma.$transaction(async (tx) => {
      await lockExpenseDay(tx, date)
      await tx.shopExpense.delete({ where: { date } })
      await recomputeChainExpense(date, tx, chain)
    }, { timeout: 30000, maxWait: 10000 })
    await syncInventoryBatchesFromDailyBalances().catch((e) => console.error('FIFO sync after expense delete error:', e))
    try {
      invalidateSupplyDashboardCache()
    } catch {}

    await autoSyncShopReportForDates([date]).catch((err) =>
      console.error('Error auto-syncing shop report after expense delete:', err)
    )
    return NextResponse.json({ success: true, deletedDate: date })
  } catch (error: any) {
    console.error('Shop expense delete error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
