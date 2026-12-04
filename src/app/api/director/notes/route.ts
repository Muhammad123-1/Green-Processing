import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/app/actions/auth'

const NOTES_SETTING_KEY = 'director_custom_notes'
// Read-only seed: used only while the DB has no notes row yet. All writes go to the DB (single source of truth).
const NOTES_SEED_FILE_PATH = path.join(process.cwd(), 'src/data/customDirectorNotes.json')

function readSeedNotes(): any[] {
  try {
    if (fs.existsSync(NOTES_SEED_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(NOTES_SEED_FILE_PATH, 'utf-8'))
      return Array.isArray(parsed.notes) ? parsed.notes : []
    }
  } catch (err) {
    console.error('Error reading director notes seed file:', err)
  }
  return []
}

async function requireDirector() {
  const session = await getSession()
  if (!session) return { session: null, error: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) }
  if (!['DIRECTOR', 'ADMIN'].includes(String(session.role || '').toUpperCase())) {
    return { session: null, error: NextResponse.json({ success: false, error: 'Ruxsat etilmagan' }, { status: 403 }) }
  }
  return { session, error: null }
}

/** Locked read inside a transaction so concurrent POST/DELETE cannot overwrite each other. */
async function readNotesLocked(tx: Prisma.TransactionClient): Promise<any[]> {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${NOTES_SETTING_KEY}))`
  const row = await tx.setting.findUnique({ where: { key: NOTES_SETTING_KEY }, select: { value: true } })
  if (!row?.value) return readSeedNotes()
  try {
    const parsed = JSON.parse(row.value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    // Never overwrite an unreadable value with a partial list
    throw new Error('NOTES_SETTING_CORRUPTED')
  }
}

async function writeNotes(tx: Prisma.TransactionClient, notes: any[]) {
  await tx.setting.upsert({
    where: { key: NOTES_SETTING_KEY },
    update: { value: JSON.stringify(notes) },
    create: { key: NOTES_SETTING_KEY, value: JSON.stringify(notes), category: 'director' },
  })
}

export async function GET() {
  const { error } = await requireDirector()
  if (error) return error
  try {
    const setting = await prisma.setting.findUnique({ where: { key: NOTES_SETTING_KEY } })
    if (setting?.value) {
      const dbNotes = JSON.parse(setting.value)
      return NextResponse.json({ success: true, notes: Array.isArray(dbNotes) ? dbNotes : [] })
    }
    return NextResponse.json({ success: true, notes: readSeedNotes() })
  } catch (err) {
    console.error('Error fetching director notes:', err)
    return NextResponse.json({ success: false, notes: [] }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireDirector()
  if (error) return error
  try {
    const body = await request.json()
    const { text, product, period, category } = body

    if (typeof text !== 'string' || !text.trim()) {
      return NextResponse.json({ success: false, error: 'Izoh matni bo‘sh bo‘lishi mumkin emas' }, { status: 400 })
    }
    if (text.length > 5000) {
      return NextResponse.json({ success: false, error: 'Izoh juda uzun (max 5000 belgi)' }, { status: 400 })
    }

    const newNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      text: text.trim(),
      product: typeof product === 'string' && product.trim() ? product.trim() : 'Umumiy',
      // No invented default period: unknown stays null
      period: typeof period === 'string' && period.trim() ? period.trim() : null,
      category: typeof category === 'string' && category.trim() ? category.trim() : 'general',
      // Author comes from the authenticated session, never from the request body
      author: session!.name,
      authorId: session!.id ?? null,
      createdAt: new Date().toISOString(),
    }

    const notes = await prisma.$transaction(async (tx) => {
      const current = await readNotesLocked(tx)
      const next = [newNote, ...current]
      await writeNotes(tx, next)
      await tx.auditLog.create({
        data: {
          tableName: 'DirectorNote',
          operation: 'CREATE',
          oldValues: null,
          newValues: JSON.stringify(newNote),
          changedByUserId: session!.id ?? null,
        },
      })
      return next
    })

    return NextResponse.json({ success: true, note: newNote, notes })
  } catch (err) {
    console.error('Error saving director note:', err)
    return NextResponse.json({ success: false, error: 'Izohni saqlashda xatolik yuz berdi' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { session, error } = await requireDirector()
  if (error) return error
  try {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID talab qilinadi' }, { status: 400 })
    }

    const result = await prisma.$transaction(async (tx) => {
      const current = await readNotesLocked(tx)
      const removed = current.find((n: any) => n.id === id)
      if (!removed) return { found: false as const, notes: current }
      const next = current.filter((n: any) => n.id !== id)
      await writeNotes(tx, next)
      // Keep the deleted note in the audit trail so it is never silently lost
      await tx.auditLog.create({
        data: {
          tableName: 'DirectorNote',
          operation: 'DELETE',
          oldValues: JSON.stringify(removed),
          newValues: null,
          changedByUserId: session!.id ?? null,
        },
      })
      return { found: true as const, notes: next }
    })

    if (!result.found) {
      return NextResponse.json({ success: false, error: 'Izoh topilmadi', notes: result.notes }, { status: 404 })
    }
    return NextResponse.json({ success: true, notes: result.notes })
  } catch (err) {
    console.error('Error deleting director note:', err)
    return NextResponse.json({ success: false, error: 'Izohni o‘chirishda xatolik yuz berdi' }, { status: 500 })
  }
}
