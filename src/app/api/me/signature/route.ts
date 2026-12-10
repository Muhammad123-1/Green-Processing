import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { prisma } from '@/lib/prisma'
import { putPublicObject } from '@/lib/r2Storage'
import { cleanSignatureImage } from '@/lib/signatureImage'
import { QUALITY_ACT_ROLES } from '@/lib/qualityActs'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 8 * 1024 * 1024

/** GET — the logged-in person's signature image (null when not uploaded) */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = await prisma.user.findUnique({ where: { id: session.id }, select: { signatureUrl: true, name: true } })
  return NextResponse.json({ signatureUrl: user?.signatureUrl || null, name: user?.name || session.name, canSign: QUALITY_ACT_ROLES.includes(String(session.role || '').toUpperCase()) })
}

/** POST multipart { file } — upload one's own signature (photo or scan); the paper becomes transparent */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Fayl tanlanmadi' }, { status: 400 })
    if (!file.type.startsWith('image/')) return NextResponse.json({ error: 'Rasm fayl kerak (PNG yoki JPG)' }, { status: 400 })
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Rasm 8 MB dan katta' }, { status: 400 })
    let png: Buffer
    try {
      png = await cleanSignatureImage(Buffer.from(await file.arrayBuffer()))
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || "Rasmni o'qib bo'lmadi" }, { status: 400 })
    }
    // a new key for every upload: acts signed before keep the image they were signed with
    const url = (await putPublicObject(`signatures/user-${session.id}-${Date.now()}.png`, png, 'image/png')) || `data:image/png;base64,${png.toString('base64')}`
    await prisma.user.update({ where: { id: session.id }, data: { signatureUrl: url } })
    return NextResponse.json({ signatureUrl: url })
  } catch (e: any) {
    console.error('signature upload', e)
    return NextResponse.json({ error: e?.message || 'Server xatosi' }, { status: 500 })
  }
}

/** DELETE — remove one's signature (signed acts keep theirs) */
export async function DELETE() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  await prisma.user.update({ where: { id: session.id }, data: { signatureUrl: null } })
  return NextResponse.json({ signatureUrl: null })
}
