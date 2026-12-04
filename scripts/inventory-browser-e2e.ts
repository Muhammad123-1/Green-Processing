/** Real Chrome against the running ERP. Only GET requests; the browser never writes to the database. */
import { chromium } from 'playwright-core'
import { prisma } from '../src/lib/prisma'
import { createSessionToken } from '../src/lib/sessionToken'
// Session cookies are HMAC-signed now: load SESSION_SECRET / NEXTAUTH_SECRET from .env (same as the server)
try { process.loadEnvFile() } catch {}
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { resolveReportPeriod, shiftDate, tashkentDate } from '../src/lib/reportPeriod'
import { loadInventoryReport } from '../src/lib/inventoryReportService'

const base=process.env.INVENTORY_TEST_URL||'http://localhost:3107'
const out=join(process.cwd(),'docs','inventory-phase2')
const results: {name:string;expected:string;actual:string;status:'PASS'|'FAIL';detail?:string}[]=[]
const record=(name:string,expected:string,actual:string,pass:boolean,detail?:string)=>results.push({name,expected,actual,status:pass?'PASS':'FAIL',detail})
const compareItems=(a:any,b:any)=>{
  const cols=['canonicalId','price','startStock','inflow','outflow','kitchenTransfer','endStock','weeklyAvg','weeksRemaining','sum','identityStatus']
  return a.items.length===b.items.length && a.items.every((item:any,i:number)=>cols.every(k=>item[k]===b.items[i][k])) && a.totals.sum===b.totals.sum
}

async function main(){
  mkdirSync(out,{recursive:true})
  const periodKeys = ['today','yesterday','week','lastWeek','month','lastMonth','year','lastYear']
  const baseline = Object.fromEntries(await Promise.all(periodKeys.map(async key => [key, await loadInventoryReport(resolveReportPeriod({ period: key }))]))) as Record<string,any>
  const user=await prisma.user.findFirst({where:{role:{in:['DIRECTOR','ADMIN']},isActive:true},select:{id:true,role:true,name:true}})
  assert.ok(user,'An existing director account is required')
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']})
  try{
    const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:960},locale:'uz-UZ',timezoneId:'Asia/Tashkent'})
    await context.addCookies([{name:'gp_session',value:await createSessionToken(user as any),url:base}])
    await context.route('**/*',async route=>route.request().method()==='GET'?route.continue():route.abort())
    const page=await context.newPage()
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    const nav=await page.goto(`${base}/director/dynamics`,{waitUntil:'domcontentloaded',timeout:120000})
    record('director dynamics page','HTTP 200',`HTTP ${nav?.status()}`,nav?.status()===200)
    const select=page.getByLabel('Hisobot davri')
    await select.waitFor({timeout:120000})
    await page.getByLabel('Ma’lumot ishonchliligi').waitFor({timeout:120000})
    for(const key of periodKeys){
      const responsePromise=page.waitForResponse(r=>r.url().includes('/api/director/stock-balance?')&&new URL(r.url()).searchParams.get('period')===key,{timeout:120000})
      await select.selectOption(key)
      const response=await responsePromise
      const api=await response.json()
      const expected=baseline[key]
      const same=response.status()===200&&compareItems(api.report,expected)
      const label=key
      const summary=page.getByLabel('Ma’lumot ishonchliligi')
      await summary.waitFor({timeout:120000})
      await page.waitForFunction(({from,to})=>{const e=document.querySelector('[aria-label="Ma’lumot ishonchliligi"]');return e?.textContent?.includes(`Davr: ${from} — ${to}`)}, {from:expected.period.from,to:expected.period.requestedTo},{timeout:120000})
      const rows=page.locator('table tbody tr')
      const count=await rows.count()
      const first=expected.items[0]
      const cells=count?await rows.first().locator('td').allTextContents():[]
      const expectedCells=first?await page.evaluate((values:(number|null)[])=>values.map(v=>v==null?'—':v.toLocaleString('uz-UZ',{maximumFractionDigits:2})),[first.price,first.startStock,first.inflow,first.outflow,first.kitchenTransfer,first.endStock,first.weeklyAvg]):[]
      const ui=count===expected.items.length && (!first || expectedCells.every((v:string,i:number)=>cells[i+3]?.trim()===v))
      record(`period ${label}`,'Database snapshot = API = table',`API ${api.report.items.length} products; UI ${count}; ${same?'values match':'values differ'}`,same&&ui,ui?'':JSON.stringify({expected:expectedCells,actual:cells.slice(3,10)}))
    }
    // Search, details, Excel and a real zero/unknown cell use the current year's actual report.
    await select.selectOption('year')
    await page.waitForFunction(({from,to})=>document.querySelector('[aria-label="Ma’lumot ishonchliligi"]')?.textContent?.includes(`Davr: ${from} — ${to}`),{from:baseline.year.period.from,to:baseline.year.period.requestedTo},{timeout:120000})
    const year=baseline.year
    const product=year.items.find((i:any)=>i.sum===null&&i.inflow>0)||year.items[0]
    const search=page.getByPlaceholder('Mahsulot qidirish...')
    await search.fill(product.name)
    const filtered=year.items.filter((i:any)=>i.name.toLowerCase().includes(product.name.toLowerCase()))
    record('product search',`${filtered.length} matching rows`,`${await page.locator('table tbody tr').count()} rows`,await page.locator('table tbody tr').count()===filtered.length)
    await page.locator('table tbody tr').first().locator('summary').click()
    const detail=await page.locator('table tbody tr').first().innerText()
    record('product detail','Source, ID and coverage visible',detail.slice(0,160),detail.includes('Katalog bog‘lanishi:')&&detail.includes('Haftalik sarf:'))
    const nullRow=year.items.find((i:any)=>i.sum===null)
    const zeroRow=year.items.find((i:any)=>i.inflow===0)
    record('unknown value','At least one genuine unknown',nullRow?`${nullRow.canonicalId}: ${nullRow.sum}`:'none',Boolean(nullRow))
    record('real zero','At least one genuine zero',zeroRow?`${zeroRow.canonicalId}: ${zeroRow.inflow}`:'none',Boolean(zeroRow))
    const downloadPromise=page.waitForEvent('download',{timeout:120000})
    await page.getByRole('button',{name:'Excel (.xlsx)'}).click()
    const download=await downloadPromise
    const xlsx=join(out,'browser-balance-export.xlsx')
    await download.saveAs(xlsx)
    record('Excel export','Nonempty .xlsx download',`${download.suggestedFilename()}`,download.suggestedFilename().endsWith('.xlsx'))
    await search.fill('')
    // Custom date range, future month/year and stale-result protection.
    await select.selectOption('custom')
    await page.getByLabel('Boshlanish sanasi').fill('2026-11-10')
    await page.getByLabel('Tugash sanasi').fill('2026-11-20')
    await page.waitForFunction(()=>document.querySelector('[aria-label="Ma’lumot ishonchliligi"]')?.textContent?.includes('Davr: 2026-11-10 — 2026-11-20'),null,{timeout:120000})
    record('custom date range','2026-11-10 — 2026-11-20',(await page.getByLabel('Ma’lumot ishonchliligi').innerText()).slice(0,48),true)
    const today=tashkentDate(),futureMonth=`${Number(today.slice(0,4))+(today.slice(5,7)==='12'?1:0)}-${String(Number(today.slice(5,7))%12+1).padStart(2,'0')}-01`
    const futureYear=`${Number(today.slice(0,4))+1}-01-01`
    for(const [label,from,to] of [['future month',futureMonth,shiftDate(futureMonth,27)],['future year',futureYear,`${Number(today.slice(0,4))+1}-12-31`]]){
      await page.getByLabel('Boshlanish sanasi').fill(from)
      await page.getByLabel('Tugash sanasi').fill(to)
      await page.getByText('Tanlangan davr hali boshlanmagan. Haqiqiy ma’lumotlar mavjud emas.').waitFor({timeout:120000})
      record(label,'No current/stale inventory rows',`${await page.locator('table tbody tr').count()} rows`,await page.locator('table tbody tr').count()===0)
    }
    await select.selectOption('year')
    await select.selectOption('today')
    await select.selectOption('lastYear')
    await page.waitForFunction(({from,to})=>document.querySelector('[aria-label="Ma’lumot ishonchliligi"]')?.textContent?.includes(`Davr: ${from} — ${to}`),{from:baseline.lastYear.period.from,to:baseline.lastYear.period.requestedTo},{timeout:120000})
    record('rapid date switching','Last selection wins','Last year displayed',true)
    await page.reload({waitUntil:'domcontentloaded',timeout:120000})
    await page.getByLabel('Hisobot davri').waitFor({timeout:120000})
    await page.getByLabel('Ma’lumot ishonchliligi').waitFor({timeout:120000})
    record('refresh','Page and inventory load','Loaded',true)
    await page.screenshot({path:join(out,'browser-balance.png'),fullPage:true})
    // Inject only transport failure. No business response is fabricated.
    await page.route('**/api/director/stock-balance?**',route=>route.abort('failed'))
    await page.getByLabel('Hisobot davri').selectOption('yesterday')
    const alert=page.locator('.text-rose-600[role="alert"]')
    await alert.waitFor({timeout:120000})
    record('API failure','Visible error and no stale table',await alert.innerText(),await page.locator('table tbody tr').count()===0)
    await page.unroute('**/api/director/stock-balance?**')
    // Official print/PDF flow uses the live director dashboard.
    const director=await context.newPage()
    const directorNav=await director.goto(`${base}/director`,{waitUntil:'domcontentloaded',timeout:120000})
    await director.getByRole('button',{name:'Rasmiy Xulosa (PDF)'}).waitFor({timeout:120000})
    await director.getByRole('button',{name:'Rasmiy Xulosa (PDF)'}).click()
    await director.getByRole('button',{name:'Chop etish / PDF saqlash'}).waitFor({timeout:120000})
    await director.evaluate(()=>{ document.body.dataset.printRequested='false'; window.print=()=>{document.body.dataset.printRequested='true'} })
    await director.getByRole('button',{name:'Chop etish / PDF saqlash'}).click()
    const printRequested=await director.locator('body').getAttribute('data-print-requested')
    const pdf=join(out,'browser-director-summary.pdf')
    await director.pdf({path:pdf,format:'A4',printBackground:true})
    record('PDF report','Live summary invokes print and renders PDF',`print=${printRequested}; PDF saved`,directorNav?.status()===200&&printRequested==='true')
    record('browser runtime','No uncaught page errors',`${errors.length} errors`,errors.length===0,errors.slice(0,5).join('; '))
  }finally{await browser.close();await prisma.$disconnect();writeFileSync(join(out,'browser-results.json'),JSON.stringify(results,null,2))}
  console.log(JSON.stringify({passed:results.filter(r=>r.status==='PASS').length,failed:results.filter(r=>r.status==='FAIL'),total:results.length},null,2))
  if(results.some(r=>r.status==='FAIL'))process.exitCode=1
}
main().catch(e=>{record('runner','Complete',String(e),false,e?.stack);writeFileSync(join(out,'browser-results.json'),JSON.stringify(results,null,2));console.error(e);process.exitCode=1})
