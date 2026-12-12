/**
 * SMS providers. SMS_PROVIDER=eskiz sends for real; anything else only writes to the server log.
 * Keys live in the environment only.
 */
import { prisma } from '../prisma'

export interface SmsResult {
  ok: boolean
  /** false: the text was only logged, nobody received it */
  real: boolean
  id?: string
  error?: string
  /** worth another try; a timeout is not (the SMS may have gone out) */
  retry?: boolean
}
export interface SmsProvider {
  name: string
  send(phone: string, text: string): Promise<SmsResult>
}

const consoleProvider: SmsProvider = {
  name: 'console',
  async send(phone, text) {
    console.log(`[sms:console] ***${phone.slice(-2)} ${text}`)
    return { ok: true, real: false }
  },
}

const BASE = 'https://notify.eskiz.uz/api'
const TOKEN_KEY = 'ESKIZ_TOKEN_V1'
const TOKEN_DAYS = 25 // Eskiz tokens are said to live 30 days; a 401 renews it earlier anyway
const TIMEOUT_MS = 15_000

async function login(): Promise<string> {
  const email = process.env.ESKIZ_EMAIL
  const password = process.env.ESKIZ_PASSWORD
  if (!email || !password) throw new Error('ESKIZ_EMAIL / ESKIZ_PASSWORD kiritilmagan')
  const res = await fetch(`${BASE}/auth/login`, { method: 'POST', body: new URLSearchParams({ email, password }), signal: AbortSignal.timeout(TIMEOUT_MS) })
  const json: any = await res.json().catch(() => null)
  const token = json?.data?.token
  if (!res.ok || !token) throw new Error(`Eskiz login: HTTP ${res.status}`)
  const value = JSON.stringify({ token, expiresAt: Date.now() + TOKEN_DAYS * 86_400_000 })
  await prisma.setting.upsert({ where: { key: TOKEN_KEY }, create: { key: TOKEN_KEY, value, category: 'secret' }, update: { value } })
  return token
}
async function savedToken(): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key: TOKEN_KEY }, select: { value: true } })
  try {
    const t = JSON.parse(row?.value || 'null')
    return t?.token && t.expiresAt > Date.now() ? t.token : null
  } catch {
    return null
  }
}

const eskiz: SmsProvider = {
  name: 'eskiz',
  async send(phone, text) {
    let token: string
    try {
      token = (await savedToken()) ?? (await login())
    } catch (e) {
      return { ok: false, real: true, error: (e as Error).message, retry: true }
    }
    const post = (t: string) => {
      const body = new URLSearchParams({ mobile_phone: phone, message: text, from: process.env.ESKIZ_FROM || '4546' })
      const secret = process.env.SMS_CALLBACK_SECRET
      const site = process.env.NEXTAUTH_URL
      if (secret && site?.startsWith('https://')) body.set('callback_url', `${site}/api/sms/eskiz-callback?secret=${encodeURIComponent(secret)}`)
      return fetch(`${BASE}/message/sms/send`, { method: 'POST', headers: { Authorization: `Bearer ${t}` }, body, signal: AbortSignal.timeout(TIMEOUT_MS) })
    }
    try {
      let res = await post(token)
      if (res.status === 401) res = await post(await login())
      const json: any = await res.json().catch(() => null)
      if (res.ok && json?.id != null) return { ok: true, real: true, id: String(json.id) }
      const why = typeof json?.message === 'string' ? json.message : JSON.stringify(json?.message ?? '')
      return { ok: false, real: true, error: `Eskiz HTTP ${res.status} ${why}`.slice(0, 300), retry: res.status >= 500 || res.status === 429 }
    } catch (e) {
      return { ok: false, real: true, error: `Eskiz: javob kelmadi (${(e as Error).name})`, retry: false }
    }
  },
}

export const smsProvider = (): SmsProvider => (process.env.SMS_PROVIDER === 'eskiz' ? eskiz : consoleProvider)
