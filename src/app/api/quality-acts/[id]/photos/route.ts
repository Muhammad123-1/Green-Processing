import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { getSession } from '@/app/actions/auth'
import { putPublicObject } from '@/lib/r2Storage'
import { QualityActError, addQualityActPhoto, canPhotographQualityAct, removeQualityActPhoto } from '@/lib/qualityActsService'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 15 * 1024 * 1024

const fail = (e: any) =>
  e instanceof QualityActError
    ? NextResponse.json({ error: e.message }, { status: e.status })
    : (console.error('quality-acts photos', e), NextResponse.json({ error: e?.message || 'Server xatosi' }, { status: 500 }))

/** POST multipart { file } — a photo from the camera button: upright, at most 2000 px, on R2 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canPhotographQualityAct(session.role)) return NextResponse.json({ error: "Rasm qo'shish huquqingiz yo'q" }, { status: 403 })
    const id = Number((await params).id)
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Rasm tanlanmadi' }, { status: 400 })
    if (!file.type.startsWith('image/')) return NextResponse.json({ error: 'Rasm fayl kerak' }, { status: 400 })
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Rasm 15 MB dan katta' }, { status: 400 })
    const jpg = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer()
    const url = await putPublicObject(`quality-acts/photos/act-${id}-${Date.now()}.jpg`, jpg, 'image/jpeg')
    if (!url) return NextResponse.json({ error: 'Rasm ombori (Cloudflare R2) sozlanmagan' }, { status: 500 })
    const act = await addQualityActPhoto(id, url, { id: session.id, name: session.name, role: session.role })
    return NextResponse.json({ act })
  } catch (e) {
    return fail(e)
  }
}

/** DELETE ?url= — the person who took the photo removes it (before the director's approval) */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const url = new URL(req.url).searchParams.get('url') || ''
    const act = await removeQualityActPhoto(Number((await params).id), url, { id: session.id, name: session.name, role: session.role })
    return NextResponse.json({ act })
  } catch (e) {
    return fail(e)
  }
}
