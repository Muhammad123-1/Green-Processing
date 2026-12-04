import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { prisma } from '../src/lib/prisma'
import { createSessionToken } from '../src/lib/sessionToken'
// Session cookies are HMAC-signed now: load SESSION_SECRET / NEXTAUTH_SECRET from .env (same as the server)
try { process.loadEnvFile() } catch {}
import { loadAuditSource } from './inventory-audit-source'

const fingerprint=(source:Awaited<ReturnType<typeof loadAuditSource>>)=>createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(source).filter(([k])=>k!=='capturedAt')))).digest('hex')

test('inventory GET routes leave operational source records unchanged',async()=>{
  const user=await prisma.user.findFirst({where:{role:{in:['DIRECTOR','ADMIN']},isActive:true},select:{id:true,role:true,name:true}})
  assert.ok(user)
  const cookie=`gp_session=${await createSessionToken(user as any)}`
  const before=fingerprint(await loadAuditSource())
  const base=process.env.INVENTORY_TEST_URL||'http://localhost:3107'
  for(const path of ['/api/shop-report','/api/shop-report/day?date=2026-10-28','/api/warehouse/inventory','/api/warehouse/macro-stats']){
    const res=await fetch(`${base}${path}`,{headers:{Cookie:cookie},signal:AbortSignal.timeout(120000)})
    assert.equal(res.status,200,path)
    await res.arrayBuffer()
  }
  await new Promise(resolve=>setTimeout(resolve,1500))
  const after=fingerprint(await loadAuditSource())
  assert.equal(after,before,'Read-only page requests changed business records')
  await prisma.$disconnect()
})
