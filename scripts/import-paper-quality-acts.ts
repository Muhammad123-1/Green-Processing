// Imports the paper rejection / conditional-acceptance acts (photos -> Cloudflare R2, text -> PaperQualityAct).
// npx tsx scripts/import-paper-quality-acts.ts "<folder with 2025/ and 2026/>" data/backups/paper-quality-acts-2025-2026.json (local, not in git)
// Re-running updates the same records (importKey) and re-uploads the photos under the same keys.
import 'dotenv/config'
import { readFileSync } from 'fs'
import path from 'path'
import sharp from 'sharp'
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { prisma } from '../src/lib/prisma'
import { inventoryMeta } from '../src/lib/inventoryReport'

const ROOT = process.argv[2]
const DATA = process.argv[3]
const acts: any[] = JSON.parse(readFileSync(DATA, 'utf8'))

const { CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL } = process.env
if (!CLOUDFLARE_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME || !R2_PUBLIC_URL) throw new Error('R2 settings missing')
const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
})
const publicUrl = (key: string) => `${R2_PUBLIC_URL.replace(/\/$/, '')}/${key}`

async function put(key: string, body: Buffer) {
  await s3.send(new PutObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key, Body: body, ContentType: 'image/jpeg', CacheControl: 'public, max-age=31536000, immutable' }))
  await s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key }))
  return publicUrl(key)
}

async function main() {
  const uploaded = new Map<string, { url: string; originalUrl: string }>()
  let n = 0
  for (const a of acts) {
    const canonicalId = inventoryMeta(a.canon).canonicalId
    if (!canonicalId || canonicalId.startsWith('custom_')) throw new Error(`no product for ${a.canon}`)
    const photos: { url: string; originalUrl: string; page: number }[] = []
    for (const [i, rel] of a.files.entries()) {
      let u = uploaded.get(rel)
      if (!u) {
        const raw = readFileSync(path.join(ROOT, rel))
        const meta = await sharp(raw).metadata()
        // the 2026 photos were taken sideways: turn them upright for reading
        let img = sharp(raw).rotate()
        // (a.rotate: the turn a sideways photo needs, when it is not the usual 270°)
        if ((meta.width || 0) > (meta.height || 0)) img = sharp(await img.toBuffer()).rotate(a.rotate ?? 270)
        const view = await img.resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
        const base = `quality-acts/paper/${a.date.slice(0, 4)}/${a.date}_act-${a.no || 'nn'}_${path.basename(rel, '.jpg').replace(/[^0-9a-z-]+/gi, '_')}`
        u = { url: await put(`${base}.jpg`, view), originalUrl: await put(`${base}_original.jpg`, raw) }
        uploaded.set(rel, u)
      }
      photos.push({ ...u, page: i + 1 })
    }
    const importKey = `${a.files[0]}|${canonicalId}`
    const data = {
      kind: a.kind,
      actNumber: a.no,
      actDate: a.date,
      productName: a.product,
      canonicalId,
      supplierName: a.supplier,
      supplierWritten: a.supplierWritten,
      quantity: a.qty,
      unit: a.unit,
      quantityText: a.qtyText,
      reason: a.reason,
      decision: a.decision,
      accepted: a.accepted,
      photos,
    }
    await prisma.paperQualityAct.upsert({ where: { importKey }, create: { importKey, ...data }, update: data })
    n++
  }
  const count = await prisma.paperQualityAct.count()
  const byKind = await prisma.paperQualityAct.groupBy({ by: ['kind'], _count: true })
  console.log('records written', n, 'in table', count, 'photos uploaded', uploaded.size, JSON.stringify(byKind.map((k) => [k.kind, k._count])))
  const sample = await prisma.paperQualityAct.findFirst({ orderBy: { actDate: 'asc' } })
  console.log('sample', sample?.actDate, sample?.canonicalId, (sample?.photos as any)?.[0]?.url?.replace(/^https:\/\/[^/]+/, '<r2>'))
  process.exit(0)
}
main().catch((e) => {
  console.error(String(e?.message || e).slice(0, 300))
  process.exit(1)
})
