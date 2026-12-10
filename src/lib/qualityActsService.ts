import { createHash } from 'crypto'
import { prisma } from './prisma'
import {
  QUALITY_ACT_SIGNERS,
  canEditQualityAct,
  canSignSlot,
  contentOf,
  isFinalQualityAct,
  isLockedQualityAct,
  QUALITY_ACT_ROLES,
  type QualityActPhoto,
  missingTexts,
  nextActNumber,
  qualityActKindOfRating,
  snapshotOfIncomingAct,
  statusOfSignatures,
  type QualityActKind,
  type QualityActSignature,
  type QualityActSnapshot,
  type QualityActTexts,
} from './qualityActs'

export class QualityActError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export interface ActUser {
  id?: number | null
  name?: string | null
  role?: string | null
}

const hashOf = (kind: QualityActKind, snapshot: QualityActSnapshot, texts: QualityActTexts) =>
  createHash('sha256').update(contentOf(kind, snapshot, texts)).digest('hex').slice(0, 16)

const textsOf = (a: { findings: string | null; decision: string | null; returnText: string | null; disposalText: string | null }): QualityActTexts => ({
  findings: a.findings,
  decision: a.decision,
  returnText: a.returnText,
  disposalText: a.disposalText,
})

const clean = (v: unknown) => {
  if (v === undefined) return undefined
  const s = v === null ? '' : String(v).trim()
  return s ? s : null
}

const event = (by: ActUser, name: string, note?: string) => ({ at: new Date().toISOString(), by: by.name || by.role || '—', event: name, note: note || null })

/** the act as the pages read it */
export function presentAct(a: any) {
  const signatures = (a.signatures || {}) as Record<string, QualityActSignature>
  const hash = hashOf(a.kind, a.snapshot as QualityActSnapshot, textsOf(a))
  return {
    id: a.id,
    kind: a.kind as QualityActKind,
    actNumber: a.actNumber,
    actDate: a.actDate,
    incomingActId: a.incomingActId,
    status: a.status,
    snapshot: a.snapshot as QualityActSnapshot,
    findings: a.findings,
    decision: a.decision,
    returnText: a.returnText,
    disposalText: a.disposalText,
    signatures,
    photos: (Array.isArray(a.photos) ? a.photos : []) as QualityActPhoto[],
    /** a signature given to other content than the act has now (never expected: edits clear them) */
    staleSlots: Object.entries(signatures).filter(([, s]) => s.hash !== hash).map(([k]) => k),
    missing: missingTexts(a.kind, textsOf(a)),
    history: a.history || [],
    createdBy: a.createdBy,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }
}
export type QualityActView = ReturnType<typeof presentAct>

/**
 * Bring the act of an incoming act in line with it: rating 2 → «Акт забраковки», 3 → «Акт условной
 * приемки», 4/5 → the act (if any) is cancelled. The data comes from the incoming act; `texts` are what
 * the controller wrote. A change of the signed content clears the signatures (they were given to other text).
 */
export async function syncQualityActOfIncoming(incomingActId: number, texts: Partial<QualityActTexts>, user: ActUser) {
  const source = await prisma.incomingRawMaterialAct.findUnique({ where: { id: incomingActId } })
  if (!source) throw new QualityActError('Kirim akti topilmadi', 404)
  const kind = qualityActKindOfRating(source.decisionRating)
  const open = await prisma.qualityDecisionAct.findMany({
    where: { incomingActId, NOT: { status: 'CANCELLED' } },
    orderBy: { id: 'desc' },
  })

  // an act of another kind (or none needed): cancelled, kept for the record
  for (const a of open) {
    // an act the director approved stands whatever happens to the incoming act
    if (a.kind === kind || isLockedQualityAct(a.status)) continue
    await prisma.qualityDecisionAct.update({
      where: { id: a.id },
      data: {
        status: 'CANCELLED',
        history: [...((a.history as any[]) || []), event(user, 'CANCELLED', kind ? `Qaror o'zgardi: ${kind}` : 'Partiya qabul qilindi (4/5)')],
      },
    })
  }
  if (!kind) {
    if (source.rejectionActNumber && open.some((a) => a.actNumber === source.rejectionActNumber)) {
      await prisma.incomingRawMaterialAct.update({ where: { id: incomingActId }, data: { rejectionActNumber: null } })
    }
    return null
  }

  const snapshot = snapshotOfIncomingAct(source)
  const current = open.find((a) => a.kind === kind)
  const editable = canEditQualityAct(user.role)
  if (!current) {
    const t: QualityActTexts = {
      findings: editable ? clean(texts.findings) ?? null : null,
      decision: editable ? clean(texts.decision) ?? null : null,
      returnText: editable ? clean(texts.returnText) ?? null : null,
      disposalText: editable ? clean(texts.disposalText) ?? null : null,
    }
    const year = Number(source.actDate.slice(0, 4)) || new Date().getFullYear()
    for (let attempt = 0; attempt < 5; attempt++) {
      const numbers = (await prisma.qualityDecisionAct.findMany({ where: { kind }, select: { actNumber: true } })).map((r) => r.actNumber)
      const actNumber = nextActNumber(kind, year, numbers)
      try {
        const created = await prisma.qualityDecisionAct.create({
          data: {
            kind,
            actNumber,
            actDate: source.actDate,
            incomingActId,
            status: 'DRAFT',
            snapshot: snapshot as any,
            ...t,
            signatures: {},
            history: [event(user, 'CREATED')],
            createdBy: user.name || user.role || null,
          },
        })
        if (kind === 'REJECTION') {
          await prisma.incomingRawMaterialAct.update({ where: { id: incomingActId }, data: { rejectionActNumber: actNumber } })
        }
        return presentAct(created)
      } catch (e: any) {
        if (e?.code !== 'P2002') throw e // the number was taken meanwhile: take the next one
      }
    }
    throw new QualityActError("Akt raqamini berib bo'lmadi, qayta urinib ko'ring", 409)
  }

  // a fully signed act is closed: its content stays as the commission signed it
  if (isFinalQualityAct(current.status)) return presentAct(current)
  const nextTexts: QualityActTexts = {
    findings: editable && texts.findings !== undefined ? clean(texts.findings) ?? null : current.findings,
    decision: editable && texts.decision !== undefined ? clean(texts.decision) ?? null : current.decision,
    returnText: editable && texts.returnText !== undefined ? clean(texts.returnText) ?? null : current.returnText,
    disposalText: editable && texts.disposalText !== undefined ? clean(texts.disposalText) ?? null : current.disposalText,
  }
  return updateContent(current, snapshot, nextTexts, user)
}

async function updateContent(current: any, snapshot: QualityActSnapshot, texts: QualityActTexts, user: ActUser) {
  const before = hashOf(current.kind, current.snapshot as QualityActSnapshot, textsOf(current))
  const after = hashOf(current.kind, snapshot, texts)
  if (before === after) return presentAct(current)
  const hadSignatures = Object.keys((current.signatures as object) || {}).length > 0
  const updated = await prisma.qualityDecisionAct.update({
    where: { id: current.id },
    data: {
      snapshot: snapshot as any,
      ...texts,
      actDate: current.actDate,
      signatures: {},
      status: 'DRAFT',
      history: [...((current.history as any[]) || []), event(user, 'EDITED', hadSignatures ? "Mazmun o'zgardi: imzolar bekor qilindi" : undefined)],
    },
  })
  if (current.kind === 'REJECTION' && current.incomingActId) {
    await prisma.incomingRawMaterialAct.update({ where: { id: current.incomingActId }, data: { rejectionActNumber: current.actNumber } }).catch(() => {})
  }
  return presentAct(updated)
}

/** the controller edits the act's text (signatures are cleared when it changes) */
export async function editQualityActTexts(id: number, texts: Partial<QualityActTexts>, user: ActUser) {
  if (!canEditQualityAct(user.role)) throw new QualityActError("Aktni faqat Sifat nazorati tahrirlaydi", 403)
  const current = await prisma.qualityDecisionAct.findUnique({ where: { id } })
  if (!current) throw new QualityActError('Akt topilmadi', 404)
  if (current.status === 'CANCELLED') throw new QualityActError('Akt bekor qilingan', 409)
  if (isFinalQualityAct(current.status)) throw new QualityActError("To'liq imzolangan aktni o'zgartirib bo'lmaydi", 409)
  const next: QualityActTexts = {
    findings: texts.findings !== undefined ? clean(texts.findings) ?? null : current.findings,
    decision: texts.decision !== undefined ? clean(texts.decision) ?? null : current.decision,
    returnText: texts.returnText !== undefined ? clean(texts.returnText) ?? null : current.returnText,
    disposalText: texts.disposalText !== undefined ? clean(texts.disposalText) ?? null : current.disposalText,
  }
  // the data is the incoming act's: read again so the act shows what it says now
  let snapshot = current.snapshot as unknown as QualityActSnapshot
  if (current.incomingActId) {
    const source = await prisma.incomingRawMaterialAct.findUnique({ where: { id: current.incomingActId } })
    if (source) snapshot = snapshotOfIncomingAct(source)
  }
  return updateContent(current, snapshot, next, user)
}

/** an electronic signature on one line of the act */
export async function signQualityAct(id: number, slot: string, user: ActUser) {
  const signer = QUALITY_ACT_SIGNERS.find((s) => s.slot === slot)
  if (!signer) throw new QualityActError("Imzo joyi noto'g'ri")
  if (!canSignSlot(user.role, slot)) throw new QualityActError("Bu qatorni imzolash huquqingiz yo'q", 403)
  const act = await prisma.qualityDecisionAct.findUnique({ where: { id } })
  if (!act) throw new QualityActError('Akt topilmadi', 404)
  if (act.status === 'CANCELLED') throw new QualityActError('Akt bekor qilingan', 409)
  const missing = missingTexts(act.kind as QualityActKind, textsOf(act))
  if (missing.length) throw new QualityActError(`Avval to'ldiring: ${missing.join(', ')}`, 409)
  const signatures = { ...((act.signatures as unknown as Record<string, QualityActSignature>) || {}) }
  if (signatures[slot]) throw new QualityActError('Bu qator allaqachon imzolangan', 409)
  if (signer.approval) {
    const left = QUALITY_ACT_SIGNERS.filter((s) => !s.approval && !signatures[s.slot])
    if (left.length) throw new QualityActError(`Direktor uch bo'lim imzolagandan keyin tasdiqlaydi. Kutilmoqda: ${left.map((s) => s.label.uz).join(', ')}`, 409)
  }
  // the signature is the person's own image, uploaded in Settings
  const account = user.id ? await prisma.user.findUnique({ where: { id: user.id }, select: { signatureUrl: true } }) : null
  if (!account?.signatureUrl) throw new QualityActError("Avval Sozlamalarda imzoingizni yuklang", 409)
  signatures[slot] = {
    userId: user.id ?? null,
    userName: user.name || user.role || '—',
    role: String(user.role || ''),
    signedAt: new Date().toISOString(),
    hash: hashOf(act.kind as QualityActKind, act.snapshot as unknown as QualityActSnapshot, textsOf(act)),
    imageUrl: account.signatureUrl,
  }
  const updated = await prisma.qualityDecisionAct.update({
    where: { id },
    data: {
      signatures: signatures as any,
      status: statusOfSignatures(signatures),
      history: [...((act.history as any[]) || []), event(user, signer.approval ? 'APPROVED' : 'SIGNED', `${signer.label.uz} — ${user.name || ''}`)],
    },
  })
  return presentAct(updated)
}

/** the signer takes the signature back while the act is not yet signed by the whole commission */
export async function withdrawQualityActSignature(id: number, slot: string, user: ActUser) {
  const act = await prisma.qualityDecisionAct.findUnique({ where: { id } })
  if (!act) throw new QualityActError('Akt topilmadi', 404)
  const signatures = { ...((act.signatures as unknown as Record<string, QualityActSignature>) || {}) }
  const sig = signatures[slot]
  if (!sig) throw new QualityActError('Bu qator imzolanmagan', 409)
  const role = String(user.role || '').toUpperCase()
  const own = sig.userId != null && user.id != null ? sig.userId === user.id : sig.role.toUpperCase() === role
  if (!own && role !== 'ADMIN') throw new QualityActError("Faqat imzo qo'ygan kishi qaytarib oladi", 403)
  if (isLockedQualityAct(act.status)) throw new QualityActError("Direktor tasdiqlagan: aktni hech kim o'zgartira olmaydi", 409)
  if (isFinalQualityAct(act.status) && role !== 'ADMIN') throw new QualityActError("Akt to'liq imzolangan: imzoni qaytarib bo'lmaydi", 409)
  delete signatures[slot]
  const updated = await prisma.qualityDecisionAct.update({
    where: { id },
    data: {
      signatures: signatures as any,
      status: statusOfSignatures(signatures),
      history: [...((act.history as any[]) || []), event(user, 'WITHDRAWN', QUALITY_ACT_SIGNERS.find((s) => s.slot === slot)?.label.uz)],
    },
  })
  return presentAct(updated)
}

/** who may photograph an act: the three departments, the director and ADMIN */
export function canPhotographQualityAct(role: string | null | undefined): boolean {
  const r = String(role || '').toUpperCase()
  return r === 'ADMIN' || QUALITY_ACT_ROLES.includes(r)
}

/** a photo taken with the system's camera button (until the director approves the act) */
export async function addQualityActPhoto(id: number, url: string, user: ActUser) {
  if (!canPhotographQualityAct(user.role)) throw new QualityActError("Rasm qo'shish huquqingiz yo'q", 403)
  const act = await prisma.qualityDecisionAct.findUnique({ where: { id } })
  if (!act) throw new QualityActError('Akt topilmadi', 404)
  if (act.status === 'CANCELLED') throw new QualityActError('Akt bekor qilingan', 409)
  if (isLockedQualityAct(act.status)) throw new QualityActError("Direktor tasdiqlagan: aktni hech kim o'zgartira olmaydi", 409)
  const photo: QualityActPhoto = { url, by: user.name || user.role || '—', role: String(user.role || ''), at: new Date().toISOString() }
  const updated = await prisma.qualityDecisionAct.update({
    where: { id },
    data: {
      photos: [...((act.photos as any[]) || []), photo] as any,
      history: [...((act.history as any[]) || []), event(user, 'PHOTO')],
    },
  })
  return presentAct(updated)
}

/** the person who took a photo takes it away (ADMIN any), until the director approves the act */
export async function removeQualityActPhoto(id: number, url: string, user: ActUser) {
  const act = await prisma.qualityDecisionAct.findUnique({ where: { id } })
  if (!act) throw new QualityActError('Akt topilmadi', 404)
  if (isLockedQualityAct(act.status)) throw new QualityActError("Direktor tasdiqlagan: aktni hech kim o'zgartira olmaydi", 409)
  const photos = ((act.photos as any[]) || []) as QualityActPhoto[]
  const photo = photos.find((p) => p.url === url)
  if (!photo) throw new QualityActError('Rasm topilmadi', 404)
  const role = String(user.role || '').toUpperCase()
  if (role !== 'ADMIN' && photo.role.toUpperCase() !== role) throw new QualityActError("Faqat rasmni olgan kishi o'chiradi", 403)
  const updated = await prisma.qualityDecisionAct.update({
    where: { id },
    data: {
      photos: photos.filter((p) => p.url !== url) as any,
      history: [...((act.history as any[]) || []), event(user, 'PHOTO_REMOVED')],
    },
  })
  return presentAct(updated)
}
