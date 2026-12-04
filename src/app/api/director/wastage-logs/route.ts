import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'
import { toNum } from '@/lib/shopReport'
import { tashkentDate, validDate } from '@/lib/reportPeriod'

// Roles that physically register defect/waste acts (they feed director defect KPIs)
const WASTAGE_WRITER_ROLES = new Set(['DIRECTOR', 'ADMIN', 'QUALITY_CONTROL', 'INSPECTOR', 'WAREHOUSE', 'PRODUCTION', 'TECHNOLOGY'])

const STAGES = new Set(['INCOMING', 'PROCESSING', 'STORAGE'])
const WASTAGE_TYPES = new Set(['ACTUAL_DEFECT', 'NATURAL_TECH_WASTE'])
const RESPONSIBILITY_STATUSES = new Set(['NOT_DETERMINED', 'UNDER_INVESTIGATION', 'DETERMINED', 'CLEARED'])

function text(value: unknown) {
  const result = String(value ?? '').trim()
  return result || null
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'DIRECTOR' && session.role !== 'ADMIN' && session.role !== 'QUALITY_CONTROL')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const pageSize = Math.min(100, Math.max(5, parseInt(searchParams.get('pageSize') || '20', 10) || 20))
    const stage = searchParams.get('stage') || ''
    const wastageType = searchParams.get('wastageType') || ''
    const productName = searchParams.get('productName') || ''
    const supplierName = searchParams.get('supplierName') || ''
    const dateFrom = searchParams.get('dateFrom') || ''
    const dateTo = searchParams.get('dateTo') || ''
    const search = searchParams.get('search') || ''

    const where: any = { isCancelled: false }

    if (stage) where.stage = stage
    if (wastageType) where.wastageType = wastageType
    if (productName) where.productName = { contains: productName, mode: 'insensitive' }
    if (supplierName) where.supplierName = { contains: supplierName, mode: 'insensitive' }

    if (dateFrom && dateTo) {
      where.incidentDate = { gte: dateFrom, lte: dateTo }
    } else if (dateFrom) {
      where.incidentDate = { gte: dateFrom }
    } else if (dateTo) {
      where.incidentDate = { lte: dateTo }
    }

    if (search) {
      where.OR = [
        { actNumber: { contains: search, mode: 'insensitive' } },
        { batchNumber: { contains: search, mode: 'insensitive' } },
        { productName: { contains: search, mode: 'insensitive' } },
        { supplierName: { contains: search, mode: 'insensitive' } },
        { reasonCategory: { contains: search, mode: 'insensitive' } },
        { detailedComment: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [totalItems, items] = await Promise.all([
      prisma.executiveWastageLog.count({ where }),
      prisma.executiveWastageLog.findMany({
        where,
        orderBy: { incidentDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])

    return NextResponse.json({
      success: true,
      items,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / pageSize),
      },
    })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!WASTAGE_WRITER_ROLES.has(String(session.role || '').toUpperCase())) {
      return NextResponse.json({ error: 'Brak akti kiritishga ruxsat yo‘q' }, { status: 403 })
    }

    const body = await req.json()
    const productName = String(body.productName || '').trim()
    const weightKg = toNum(body.weightKg)
    // Unknown enum values are rejected instead of being silently re-labelled
    if (body.stage != null && body.stage !== '' && !STAGES.has(body.stage)) {
      return NextResponse.json({ error: "Bosqich (stage) noto'g'ri" }, { status: 400 })
    }
    if (body.wastageType != null && body.wastageType !== '' && !WASTAGE_TYPES.has(body.wastageType)) {
      return NextResponse.json({ error: "Brak turi (wastageType) noto'g'ri" }, { status: 400 })
    }
    const stage = STAGES.has(body.stage) ? body.stage : 'PROCESSING'
    const wastageType = WASTAGE_TYPES.has(body.wastageType) ? body.wastageType : 'ACTUAL_DEFECT'

    if (!productName) {
      return NextResponse.json({ error: 'Mahsulot nomini kiriting' }, { status: 400 })
    }
    if (weightKg <= 0) {
      return NextResponse.json({ error: "Brak vazni 0 dan katta bo'lishi kerak" }, { status: 400 })
    }

    // Tashkent business date (UTC would record "yesterday" between 00:00 and 05:00)
    const todayStr = tashkentDate()
    const incidentDate = body.incidentDate ? String(body.incidentDate) : todayStr
    if (!validDate(incidentDate) || incidentDate > todayStr) {
      return NextResponse.json({ error: "Hodisa sanasi noto'g'ri yoki kelajakda" }, { status: 400 })
    }

    const manualActNumber = body.actNumber ? String(body.actNumber).trim() : ''
    const nextActNumber = async () => {
      const datePart = incidentDate.replace(/-/g, '')
      const prefix = `BRK-${datePart}-`
      const sameDay = await prisma.executiveWastageLog.findMany({
        where: { actNumber: { startsWith: prefix } },
        select: { actNumber: true },
      })
      const maxSeq = sameDay.reduce((m, r) => {
        const n = Number(r.actNumber.slice(prefix.length))
        return Number.isInteger(n) && n > m ? n : m
      }, 0)
      return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`
    }

    const incidentTime =
      body.incidentTime ||
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())

    // Concurrent creates may pick the same generated number (unique column): retry a few times on P2002
    let log: any = null
    for (let attempt = 0; attempt < 5 && !log; attempt++) {
      const actNumber = manualActNumber || (await nextActNumber())
      try {
        log = await prisma.executiveWastageLog.create({
      data: {
        actNumber,
        batchNumber: body.batchNumber ? String(body.batchNumber).trim() : null,
        productName,
        supplierName: body.supplierName ? String(body.supplierName).trim() : null,
        reportedById: session.id,
        reportedByName: session.name,
        receivedByName: text(body.receivedByName),
        stage,
        wastageType,
        weightKg,
        reasonCategory: body.reasonCategory || 'Boshqa',
        detailedComment: body.detailedComment ? String(body.detailedComment).trim() : null,
        photoUrl: body.photoUrl ? String(body.photoUrl).trim() : null,
        documentUrl: text(body.documentUrl),
        incidentDate,
        incidentTime,
      },
    })
      } catch (err: any) {
        if (err?.code === 'P2002') {
          if (manualActNumber) {
            return NextResponse.json({ error: `Akt raqami ${manualActNumber} allaqachon mavjud` }, { status: 409 })
          }
          continue
        }
        throw err
      }
    }
    if (!log) return NextResponse.json({ error: 'Akt raqamini ajratib bo‘lmadi, qayta urinib ko‘ring' }, { status: 409 })

    // Audit Log
    await prisma.auditLog.create({
      data: {
        tableName: 'ExecutiveWastageLog',
        operation: 'INSERT',
        newValues: JSON.stringify(log),
        changedByUserId: session.id,
      },
    }).catch(() => null)

    return NextResponse.json({ success: true, log })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session || (session.role !== 'DIRECTOR' && session.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Faqat direktor bekor qilishi mumkin' }, { status: 403 })
    }

    const body = await req.json()
    const id = parseInt(body.id, 10)
    if (!id) return NextResponse.json({ error: 'Yozuv ID sini kiriting' }, { status: 400 })

    const previous = await prisma.executiveWastageLog.findUnique({ where: { id } })
    if (!previous) return NextResponse.json({ error: 'Yozuv topilmadi' }, { status: 404 })
    // A cancelled act is final: re-cancelling would overwrite the original reason
    if (previous.isCancelled) {
      return NextResponse.json({ error: 'Yozuv allaqachon bekor qilingan' }, { status: 409 })
    }

    let updated
    let operation: 'CANCEL' | 'RESPONSIBILITY_DECISION'

    if (body.action === 'RESPONSIBILITY_DECISION') {
      const responsibilityStatus = String(body.responsibilityStatus || '')
      const responsiblePersonName = text(body.responsiblePersonName)
      const responsibilityDecisionNote = text(body.responsibilityDecisionNote)
      const investigatedByName = text(body.investigatedByName)

      if (!RESPONSIBILITY_STATUSES.has(responsibilityStatus)) {
        return NextResponse.json({ error: "Javobgarlik holati noto'g'ri" }, { status: 400 })
      }
      if (responsibilityStatus === 'DETERMINED' && (!responsiblePersonName || !responsibilityDecisionNote)) {
        return NextResponse.json({ error: "Javobgar shaxs va tasdiqlovchi qaror asosini kiriting" }, { status: 400 })
      }
      if (responsibilityStatus !== 'DETERMINED' && responsiblePersonName) {
        return NextResponse.json({ error: "Shaxs faqat tasdiqlangan javobgarlik qarorida belgilanadi" }, { status: 400 })
      }

      updated = await prisma.executiveWastageLog.update({
        where: { id },
        data: {
          investigatedByName,
          responsibilityStatus,
          responsiblePersonName: responsibilityStatus === 'DETERMINED' ? responsiblePersonName : null,
          responsibilityDecisionNote,
          responsibilityDecidedAt: responsibilityStatus === 'DETERMINED' ? new Date() : null,
        },
      })
      operation = 'RESPONSIBILITY_DECISION'
    } else {
      const cancelReason = String(body.cancelReason || '').trim()
      if (!cancelReason) {
        return NextResponse.json({ error: 'Bekor qilish sababini kiriting' }, { status: 400 })
      }
      updated = await prisma.executiveWastageLog.update({
        where: { id },
        data: {
          isCancelled: true,
          cancelReason: `${cancelReason} (Bekor qildi: ${session.name})`,
        },
      })
      operation = 'CANCEL'
    }

    await prisma.auditLog.create({
      data: {
        tableName: 'ExecutiveWastageLog',
        operation,
        oldValues: JSON.stringify(previous),
        newValues: JSON.stringify(updated),
        changedByUserId: session.id,
      },
    }).catch(() => null)

    return NextResponse.json({ success: true, log: updated })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Server xatoligi' }, { status: 500 })
  }
}
