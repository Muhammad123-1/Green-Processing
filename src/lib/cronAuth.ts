/** «Authorization: Bearer <CRON_SECRET>», as Vercel cron and an outside scheduler send it. */
export function isCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) {
    console.warn('[cron] CRON_SECRET (>=16 chars) is not configured: scheduled jobs cannot run')
  }
  return Boolean(secret && secret.length >= 16 && req.headers.get('authorization') === `Bearer ${secret}`)
}
