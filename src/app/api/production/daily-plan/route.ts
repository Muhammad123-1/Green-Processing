/**
 * Daily production plan (customer request file -> plan -> raw material check -> end of day).
 *   GET   ?date=YYYY-MM-DD                 the day's plan, raw material needs vs stock, shortages
 *   GET   ?history=1&from=&to=             plan vs actual per day (analytics)
 *   POST  multipart { file, planDate?, preview? }  import the request file (production); preview=1 only reads it
 *         (plan date defaults to the shipment date in the file: plans can be entered days ahead)
 *   PATCH { date, action: 'notify' }       send the shortage list to Supply
 *   PATCH { date, action: 'close', lines: [{ id, actualQty, rawUsedQty?, reason? }], note? }
 *   PATCH { date, action: 'shortage-status', requestId, canonicalId, status: PENDING|PARTIAL|COVERED, coveredKg?, note? }  production
 *   PATCH { date, action: 'reopen' }       director / admin
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { tashkentDate } from '@/lib/reportPeriod'
import { serverErrorResponse } from '@/lib/apiErrorResponse'
import {
  PlanError,
  canManagePlan,
  canViewPlan,
  closePlanDay,
  importPlanFile,
  loadPlanHistory,
  loadPlanView,
  notifySupply,
  reopenPlanDay,
  updateSupplyRequestItem,
} from '@/lib/dailyPlanService'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const isYmd = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)

function fail(e: unknown, label: string) {
  if (e instanceof PlanError) return NextResponse.json({ error: e.message }, { status: e.status })
  return serverErrorResponse(e, label)
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewPlan(session.role)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
    const sp = request.nextUrl.searchParams
    const today = tashkentDate()
    if (sp.get('history')) {
      const to = isYmd(sp.get('to')) ? sp.get('to')! : today
      const from = isYmd(sp.get('from')) ? sp.get('from')! : `${to.slice(0, 7)}-01`
      return NextResponse.json({ from, to, days: await loadPlanHistory(from, to) })
    }
    const date = isYmd(sp.get('date')) ? sp.get('date')! : today
    const view = await loadPlanView(date, { showPendingKg: String(session.role).toUpperCase() !== 'PRODUCTION' })
    return NextResponse.json({ date, today, can: { manage: canManagePlan(session.role), reopen: ['DIRECTOR', 'ADMIN'].includes(String(session.role).toUpperCase()) }, ...view })
  } catch (e) {
    return fail(e, 'daily-plan GET')
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManagePlan(session.role)) return NextResponse.json({ error: 'Rejani faqat ishlab chiqarish yuklaydi' }, { status: 403 })
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) throw new PlanError('Fayl tanlanmagan')
    if (!/\.xlsx$/i.test(file.name)) throw new PlanError('Faqat .xlsx fayl')
    const result = await importPlanFile({
      data: await file.arrayBuffer(),
      fileName: file.name,
      planDate: String(form.get('planDate') || '') || null,
      sheet: String(form.get('sheet') || '') || null,
      mode: form.get('mode') === 'add' ? 'add' : 'replace',
      user: session.name || 'user',
      preview: form.get('preview') === '1',
    })
    return NextResponse.json(result, { status: result.preview ? 200 : 201 })
  } catch (e) {
    return fail(e, 'daily-plan POST')
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await request.json().catch(() => ({}))
    const date = String(body.date || '')
    if (!isYmd(date)) throw new PlanError('Sana noto\'g\'ri')
    const user = session.name || 'user'
    const roleUp = String(session.role).toUpperCase()
    if (body.action === 'reopen') {
      if (!['DIRECTOR', 'ADMIN'].includes(roleUp)) return NextResponse.json({ error: "Faqat direktor qayta ocha oladi" }, { status: 403 })
      await reopenPlanDay(date)
      return NextResponse.json({ ok: true })
    }
    if (!canManagePlan(session.role)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 })
    if (body.action === 'notify') return NextResponse.json(await notifySupply(date, user))
    if (body.action === 'shortage-status') return NextResponse.json(await updateSupplyRequestItem({ requestId: Number(body.requestId), canonicalId: String(body.canonicalId || ''), status: body.status, coveredKg: body.coveredKg, note: body.note, user }))
    if (body.action === 'close') return NextResponse.json(await closePlanDay({ date, lines: Array.isArray(body.lines) ? body.lines : [], note: body.note, user }))
    throw new PlanError("Noma'lum amal")
  } catch (e) {
    return fail(e, 'daily-plan PATCH')
  }
}
