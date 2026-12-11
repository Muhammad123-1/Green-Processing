/**
 * 1C client: we ask 1C for data over its standard OData (REST) interface.
 *
 * Settings (Vercel → Environment Variables, and .env locally; never in the code):
 *   ONEC_ODATA_URL        https://1c.techstores.uz/demo/odata/standard.odata  (Cloudflare Tunnel → Apache :8090 → 1C)
 *   ONEC_ODATA_USER       a 1C user with read-only rights
 *   ONEC_ODATA_PASSWORD
 *   ONEC_CF_CLIENT_ID     optional: Cloudflare Access service token, when 1C sits behind a tunnel
 *   ONEC_CF_CLIENT_SECRET
 *
 * 1C's names are Russian (Document_ПоступлениеТоваровУслуг …) and differ between configurations:
 * read them from $metadata (see listEntitySets) before mapping a document.
 */

export interface ODataQuery {
  /** $filter, e.g. "Date ge datetime'2026-01-01T00:00:00' and Posted eq true" */
  filter?: string
  /** $select: only these fields */
  select?: string[]
  /** $expand: referenced objects inline (e.g. Контрагент) */
  expand?: string[]
  /** $orderby, e.g. "Date asc" */
  orderby?: string
  top?: number
  skip?: number
}

export class OneCError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

export function oneCConfig() {
  const url = process.env.ONEC_ODATA_URL?.replace(/\/+$/, '')
  const user = process.env.ONEC_ODATA_USER
  const password = process.env.ONEC_ODATA_PASSWORD
  if (!url || !user || !password) return null
  return { url, user, password, cfId: process.env.ONEC_CF_CLIENT_ID || undefined, cfSecret: process.env.ONEC_CF_CLIENT_SECRET || undefined }
}

/** The request URL: the entity name is percent-encoded (Cyrillic), the answer always JSON. Pure, tested. */
export function buildODataUrl(base: string, entity: string, q: ODataQuery = {}): string {
  const params = new URLSearchParams({ $format: 'json' })
  if (q.filter) params.set('$filter', q.filter)
  if (q.select?.length) params.set('$select', q.select.join(','))
  if (q.expand?.length) params.set('$expand', q.expand.join(','))
  if (q.orderby) params.set('$orderby', q.orderby)
  if (q.top != null) params.set('$top', String(q.top))
  if (q.skip) params.set('$skip', String(q.skip))
  const path = entity ? `/${encodeURIComponent(entity).replace(/%2F/gi, '/').replace(/%28/g, '(').replace(/%29/g, ')').replace(/%27/g, "'")}` : '/'
  return `${base.replace(/\/+$/, '')}${path}?${params.toString().replace(/\+/g, '%20')}`
}

/** OData datetime literal for a YYYY-MM-DD day: datetime'2026-01-01T00:00:00' */
export const odataDate = (ymd: string, endOfDay = false) => `datetime'${ymd}T${endOfDay ? '23:59:59' : '00:00:00'}'`

/** One GET to 1C. Throws OneCError with a readable message (not configured, wrong password, unreachable …). */
export async function oneCGet<T = any>(entity: string, q: ODataQuery = {}, timeoutMs = 25_000): Promise<T> {
  const cfg = oneCConfig()
  if (!cfg) throw new OneCError("1C ulanishi sozlanmagan (ONEC_ODATA_URL / USER / PASSWORD)")
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Basic ${Buffer.from(`${cfg.user}:${cfg.password}`, 'utf8').toString('base64')}`,
  }
  if (cfg.cfId && cfg.cfSecret) {
    headers['CF-Access-Client-Id'] = cfg.cfId
    headers['CF-Access-Client-Secret'] = cfg.cfSecret
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(buildODataUrl(cfg.url, entity, q), { headers, signal: ctrl.signal, cache: 'no-store' })
  } catch (e: any) {
    throw new OneCError(e?.name === 'AbortError' ? "1C javob bermadi (vaqt tugadi)" : `1C serveriga ulanib bo'lmadi: ${e?.message || e}`)
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 401) throw new OneCError("1C login yoki paroli noto'g'ri", 401)
  if (res.status === 403) throw new OneCError("1C foydalanuvchisida bu obyektga ruxsat yo'q", 403)
  if (res.status === 404) throw new OneCError(`1C'da topilmadi: ${entity || 'OData'} (manzildagi baza nomi yoki port noto'g'ri)`, 404)
  if (res.status === 502 || res.status === 530) throw new OneCError("1C kompyuteriga yetib bo'lmadi: Apache yoki tunnel ishlamayapti (502)", res.status)
  const text = await res.text()
  if (!res.ok && /Не найден тип|Не найдено|not found/i.test(text)) {
    throw new OneCError(`${entity} OData tarkibiga kiritilmagan (1C: Настройка стандартного интерфейса OData)`, res.status)
  }
  if (!res.ok) throw new OneCError(`1C xatosi ${res.status}: ${text.slice(0, 300)}`, res.status)
  if (/^\s*</.test(text) && /It works!/i.test(text)) throw new OneCError("Apache javob berdi, lekin 1C emas: ONEC_ODATA_URL oxirida /<baza>/odata/standard.odata bo'lsin")
  try {
    return JSON.parse(text)
  } catch {
    throw new OneCError('1C JSON qaytarmadi: ' + text.slice(0, 200))
  }
}

/** All rows of an entity, page by page ($top/$skip), so a long period is not one huge answer. */
export async function oneCList<T = any>(entity: string, q: Omit<ODataQuery, 'top' | 'skip'> = {}, pageSize = 500, maxRows = 50_000): Promise<T[]> {
  const out: T[] = []
  for (let skip = 0; skip < maxRows; skip += pageSize) {
    const page = await oneCGet<{ value: T[] }>(entity, { ...q, top: pageSize, skip })
    out.push(...(page.value || []))
    if (!page.value || page.value.length < pageSize) break
  }
  return out
}

/** What 1C publishes over OData: the names of the catalogs, documents and registers we may read. */
export async function listEntitySets(): Promise<string[]> {
  const root = await oneCGet<{ value: { name: string; url: string }[] }>('')
  return (root.value || []).map((v) => v.name)
}
