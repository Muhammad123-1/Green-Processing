/**
 * Periodic medical examination (medosmotr): every employee is examined every 6 months.
 *
 *   GREEN    less than 5 months since the last exam
 *   RED      from 5 months    (light red: the exam is due within a month)
 *   EXPIRED  6 months passed  (bright red, listed first: overdue)
 *   NO_DATE  no valid last-exam date (must be checked by the nurse)
 *
 * The status and the next exam date are calculated by PostgreSQL (refreshMedicalExamStatuses), against
 * today's date in Tashkent, and stored in the table. `medicalExamStatus` is the same rule in TypeScript
 * for tests and for the form preview.
 */
import type { Prisma, PrismaClient } from '@prisma/client'

export type MedicalExamStatus = 'GREEN' | 'RED' | 'EXPIRED' | 'NO_DATE'
export const MEDICAL_EXAM_STATUSES: MedicalExamStatus[] = ['EXPIRED', 'RED', 'NO_DATE', 'GREEN']
/** Statuses the nurse has to act on (the page opens on these). */
export const MEDICAL_EXAM_ATTENTION: MedicalExamStatus[] = ['EXPIRED', 'RED', 'NO_DATE']
export const EXAM_PERIOD_MONTHS = 6

/** A driver is whoever holds a driver's position («водитель», «Ҳайдовчи», «haydovchi», «Водитель-экспедитор» …). */
export const isDriverPosition = (position: string) => /водител|ҳайдовчи|хайдовчи|haydovchi|driver/i.test(position)

/** Recalculates next exam date and status of every row in the database; returns rows changed. */
export async function refreshMedicalExamStatuses(db: PrismaClient | Prisma.TransactionClient, ids?: number[]): Promise<number> {
  const filter = ids && ids.length ? `AND "id" = ANY($1::int[])` : ''
  const sql = `
    WITH t AS (SELECT (NOW() AT TIME ZONE 'Asia/Tashkent')::date AS today),
    calc AS (
      SELECT e."id",
        CASE WHEN e."lastExamDate" IS NULL THEN NULL
             ELSE (e."lastExamDate" + INTERVAL '6 months')::date END AS next_date,
        CASE
          WHEN e."lastExamDate" IS NULL THEN 'NO_DATE'
          WHEN t.today >= (e."lastExamDate" + INTERVAL '6 months')::date THEN 'EXPIRED'
          WHEN t.today >= (e."lastExamDate" + INTERVAL '5 months')::date THEN 'RED'
          ELSE 'GREEN'
        END AS new_status
      FROM "EmployeeMedicalExam" e, t
      WHERE TRUE ${filter}
    )
    UPDATE "EmployeeMedicalExam" e
    SET "status" = calc.new_status, "nextExamDate" = calc.next_date, "updatedAt" = NOW()
    FROM calc
    WHERE e."id" = calc."id"
      AND (e."status" IS DISTINCT FROM calc.new_status OR e."nextExamDate" IS DISTINCT FROM calc.next_date)`
  return ids && ids.length ? db.$executeRawUnsafe(sql, ids) : db.$executeRawUnsafe(sql)
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`

/** Calendar month addition like PostgreSQL: 31 Aug + 6 months = 28/29 Feb. */
export function addMonthsYmd(dateYmd: string, months: number, days = 0): string {
  const [y, m, d] = dateYmd.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const res = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastDay)))
  res.setUTCDate(res.getUTCDate() + days)
  return ymd(res)
}

export function medicalExamStatus(lastExamYmd: string | null | undefined, todayYmd: string): MedicalExamStatus {
  // a date the nurse set in the future is counted like any other: 6 months from that date
  if (!lastExamYmd || !/^\d{4}-\d{2}-\d{2}$/.test(lastExamYmd)) return 'NO_DATE'
  if (todayYmd >= addMonthsYmd(lastExamYmd, 6)) return 'EXPIRED'
  if (todayYmd >= addMonthsYmd(lastExamYmd, 5)) return 'RED'
  return 'GREEN'
}

/** "4 oy 20 kun" style elapsed time between two dates. */
export function elapsedMonthsDays(fromYmd: string, toYmd: string): { months: number; days: number } | null {
  if (!fromYmd || !toYmd || fromYmd > toYmd) return null
  let months = 0
  while (addMonthsYmd(fromYmd, months + 1) <= toYmd) months++
  const anchor = Date.parse(`${addMonthsYmd(fromYmd, months)}T00:00:00Z`)
  const days = Math.round((Date.parse(`${toYmd}T00:00:00Z`) - anchor) / 86_400_000)
  return { months, days }
}

/** Parses "13.11.2026г", "3.11.2026", "2026-11-13" to YYYY-MM-DD (invalid dates -> null). */
export function parseExamDate(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.replace(/г\.?/i, '').trim()
  let y: number, m: number, d: number
  const dot = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (dot) [d, m, y] = [Number(dot[1]), Number(dot[2]), Number(dot[3])]
  else if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else return null
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return ymd(date)
}
