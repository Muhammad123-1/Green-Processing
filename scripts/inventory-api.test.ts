/** Read-only HTTP integration tests against a locally running ERP server. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import { prisma } from '../src/lib/prisma'
import { createSessionToken } from '../src/lib/sessionToken'
// Session cookies are HMAC-signed now: load SESSION_SECRET / NEXTAUTH_SECRET from .env (same as the server)
try { process.loadEnvFile() } catch {}
import { tashkentDate } from '../src/lib/reportPeriod'

const base = process.env.INVENTORY_TEST_URL || 'http://localhost:3107'
const year = Number(tashkentDate().slice(0, 4))
let cookie: string
before(async () => {
  const user = await prisma.user.findFirst({ where: { role: { in: ['ADMIN', 'DIRECTOR'] }, isActive: true }, select: { id: true, role: true, name: true } })
  assert.ok(user, 'An existing authorized local user is required; this test never creates users')
  cookie = `gp_session=${await createSessionToken(user as any)}`
})
after(() => prisma.$disconnect())
async function get(path: string) { return fetch(`${base}${path}`, { headers: { Cookie: cookie }, signal: AbortSignal.timeout(120000) }) }

test('API rejects unauthenticated inventory access', async () => {
  const res = await fetch(`${base}/api/director/stock-balance`)
  assert.equal(res.status, 403)
})
test('director pages render with the existing authenticated session', async () => {
  for (const path of ['/director', '/director/dynamics']) {
    const res = await get(path)
    assert.equal(res.status, 200)
    assert.match(await res.text(), /<html/)
  }
})
test('all director report APIs reject invalid and reversed date ranges', async () => {
  for (const endpoint of ['stock-balance', 'executive', 'dynamics', '']) {
    for (const range of ['from=2026-02-30&to=2026-03-01', 'from=2026-11-30&to=2026-01-01']) {
      const res = await get(`/api/director${endpoint ? `/${endpoint}` : ''}?${range}`)
      assert.equal(res.status, 400, endpoint)
    }
  }
})
test('future year is empty in stock, executive, dashboard, dynamics and export', async () => {
  const range = `from=${year + 1}-01-01&to=${year + 1}-12-31`
  for (const endpoint of ['stock-balance', 'executive', '', 'dynamics']) {
    const res = await get(`/api/director${endpoint ? `/${endpoint}` : ''}?${range}`)
    assert.equal(res.status, 200, endpoint)
    const json = await res.json()
    assert.equal(json.hasData, false, endpoint)
    if (endpoint === 'stock-balance') assert.equal(json.currentTable, null)
    if (endpoint === 'executive') { assert.deepEqual(json.productBalances, []); assert.deepEqual(json.activeFifoQueue, []) }
    if (endpoint === 'dynamics') assert.deepEqual(json.expenseKg, [])
  }
  assert.equal((await get(`/api/director/export?type=balance&${range}`)).status, 404)
})
test('dashboard, executive and balance share the same real inventory results', async () => {
  const range = `from=${year}-01-01&to=${year}-12-31`
  const reports: any[] = []
  for (const endpoint of ['stock-balance', 'executive', '']) {
    const res = await get(`/api/director${endpoint ? `/${endpoint}` : ''}?${range}`)
    assert.equal(res.status, 200)
    reports.push(await res.json())
  }
  const [balance, executive, dashboard] = reports
  assert.deepEqual(balance.report.totals, executive.inventoryTotals); assert.deepEqual(executive.inventoryTotals, dashboard.inventoryTotals)
  const byId = (items: any[]) => [...items].sort((a, b) => String(a.canonicalId).localeCompare(String(b.canonicalId)))
  assert.deepEqual(byId(balance.report.items), byId(executive.productBalances.map((p: any) => p.inventoryDetails)))
  assert.equal(balance.report.period.to, tashkentDate())
})
test('Excel exports exactly the selected inventory values and unknown states', async () => {
  const range = `from=${year}-01-01&to=${year}-12-31`
  const json = await (await get(`/api/director/stock-balance?${range}`)).json()
  const res = await get(`/api/director/export?type=balance&${range}`)
  assert.equal(res.status, 200)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(Buffer.from(await res.arrayBuffer()) as any)
  const sheet = workbook.worksheets[0]
  for (const [index, item] of json.report.items.entries()) {
    const row = sheet.getRow(index + 4)
    assert.equal(row.getCell(5).value, item.startStock ?? 'Ma’lumot yetarli emas')
    assert.equal(row.getCell(9).value, item.endStock ?? 'Ma’lumot yetarli emas')
    assert.equal(row.getCell(12).value, item.sum ?? 'Ma’lumot yetarli emas')
  }
  assert.equal(sheet.getRow(json.report.items.length + 4).getCell(12).value, json.report.totals.sum ?? 'Ma’lumot yetarli emas')
})
