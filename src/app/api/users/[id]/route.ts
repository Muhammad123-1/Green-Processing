import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'

type Params = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    // the API is outside the page middleware: without this anyone could change a password or a role
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!['ADMIN','DIRECTOR','HR'].includes(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { id } = await params
    const body = await request.json()
    if (body.role === 'ADMIN' && session.role !== 'ADMIN') {
      return NextResponse.json({ error: 'ADMIN rolini faqat ADMIN bera oladi' }, { status: 403 })
    }
    const target = await prisma.user.findUnique({ where: { id: parseInt(id) }, select: { role: true } })
    if (target?.role === 'ADMIN' && session.role !== 'ADMIN') {
      return NextResponse.json({ error: 'ADMIN foydalanuvchini faqat ADMIN o‘zgartira oladi' }, { status: 403 })
    }
    const data: Record<string, unknown> = { name: body.name, role: body.role }
    if (body.password) data.password = body.password
    if (body.medicalClearance !== undefined) data.medicalClearance = body.medicalClearance
    if (body.supplierId !== undefined) data.supplierId = body.supplierId ? parseInt(body.supplierId) : null

    const user = await prisma.user.update({
      where: { id: parseInt(id) },
      data,
      select: { 
        id: true, 
        name: true, 
        username: true, 
        role: true, 
        medicalClearance: true, 
        isActive: true, 
        supplierId: true,
        supplier: { select: { id: true, name: true } },
        createdAt: true 
      },
    })
    return NextResponse.json(user)
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!['ADMIN','DIRECTOR','HR'].includes(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { id } = await params
    const target = await prisma.user.findUnique({ where: { id: parseInt(id) }, select: { role: true } })
    if (target?.role === 'ADMIN' && session.role !== 'ADMIN') {
      return NextResponse.json({ error: 'ADMIN foydalanuvchini faqat ADMIN o‘zgartira oladi' }, { status: 403 })
    }
    const body = await request.json()
    const user = await prisma.user.update({
      where: { id: parseInt(id) },
      data: { isActive: body.isActive },
      select: { id: true, name: true, username: true, role: true, isActive: true, createdAt: true },
    })
    return NextResponse.json(user)
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
