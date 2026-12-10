import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

/**
 * Cloudflare R2 (public bucket): puts one object and returns its public URL, or null when R2 is not
 * configured (the caller decides what to do then).
 */
export async function putPublicObject(key: string, body: Buffer, contentType: string): Promise<string | null> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET_NAME
  const publicUrl = process.env.R2_PUBLIC_URL
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return null
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${accountId}.r2.cloudflarestorage.com`, credentials: { accessKeyId, secretAccessKey } })
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }))
  return `${publicUrl.replace(/\/$/, '')}/${key}`
}
