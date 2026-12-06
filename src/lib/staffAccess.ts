/**
 * Staff pay data (phone, salary, pay day, hire date) is visible only to HR and the director.
 * The system administrator does not see it (neither in the UI nor through the API).
 */
export function canViewStaffPay(role: string | null | undefined): boolean {
  const r = String(role || '').toUpperCase()
  return r === 'HR' || r === 'DIRECTOR'
}

export const STAFF_FORBIDDEN_MESSAGE = "Xodimlar ma'lumotlari (maosh, telefon) faqat HR va Direktor uchun"

/** Day of the month for the salary: an integer 1..31, or null when not set. */
export function parsePayDay(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : undefined
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Whole years / months / days between a hire date (YYYY-MM-DD) and today (YYYY-MM-DD). */
export function tenureBetween(hireYmd: string, todayYmd: string): { years: number; months: number; days: number } | null {
  const h = hireYmd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  const t = todayYmd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!h || !t || hireYmd.slice(0, 10) > todayYmd.slice(0, 10)) return null
  let y = Number(t[1]) - Number(h[1])
  let m = Number(t[2]) - Number(h[2])
  let d = Number(t[3]) - Number(h[3])
  if (d < 0) {
    m -= 1
    d += new Date(Date.UTC(Number(t[1]), Number(t[2]) - 1, 0)).getUTCDate()
  }
  if (m < 0) {
    y -= 1
    m += 12
  }
  return { years: y, months: m, days: d }
}

export const ymdOf = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
