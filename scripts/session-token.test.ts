import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionToken, verifySessionToken, SESSION_MAX_AGE_SECONDS } from '../src/lib/sessionToken'

// The secret is read on every call, so setting it here (before any test runs) is enough
process.env.SESSION_SECRET = 'test-secret-for-session-token-unit-tests'

const user = { id: 7, role: 'WAREHOUSE', name: 'Omborchi', supplierId: null }

test('Session token: valid signed token round-trips', async () => {
  const token = await createSessionToken(user)
  const session = await verifySessionToken(token)
  assert.deepEqual(session, { id: 7, role: 'WAREHOUSE', name: 'Omborchi', supplierId: null })
})

test('Session token: forged role / tampered payload is rejected', async () => {
  const token = await createSessionToken(user)
  const [, sig] = token.split('.')
  const forgedPayload = Buffer.from(JSON.stringify({ id: 7, role: 'DIRECTOR', name: 'x', iat: 1, exp: 9999999999 }))
    .toString('base64url')
  assert.equal(await verifySessionToken(`${forgedPayload}.${sig}`), null)
})

test('Session token: legacy unsigned base64 JSON cookie is rejected', async () => {
  const legacy = Buffer.from(JSON.stringify({ id: 1, role: 'DIRECTOR', name: 'Direktor' })).toString('base64')
  assert.equal(await verifySessionToken(legacy), null)
  assert.equal(await verifySessionToken(''), null)
  assert.equal(await verifySessionToken(null), null)
  assert.equal(await verifySessionToken('a.b.c'), null)
})

test('Session token: expired token is rejected', async () => {
  const issuedAt = Date.parse('2026-01-01T00:00:00Z')
  const token = await createSessionToken(user, issuedAt)
  assert.ok(await verifySessionToken(token, issuedAt + 1000))
  assert.equal(await verifySessionToken(token, issuedAt + (SESSION_MAX_AGE_SECONDS + 1) * 1000), null)
})

test('Session token: a token signed with another secret is rejected', async () => {
  const token = await createSessionToken(user)
  process.env.SESSION_SECRET = 'a-completely-different-secret-value'
  try {
    assert.equal(await verifySessionToken(token), null)
  } finally {
    process.env.SESSION_SECRET = 'test-secret-for-session-token-unit-tests'
  }
})

test('Session token: no (or too short) secret fails closed', async () => {
  const saved = { s: process.env.SESSION_SECRET, n: process.env.NEXTAUTH_SECRET }
  const token = await createSessionToken(user)
  process.env.SESSION_SECRET = 'short'
  delete process.env.NEXTAUTH_SECRET
  try {
    await assert.rejects(() => createSessionToken(user), /SESSION_SECRET_NOT_CONFIGURED/)
    assert.equal(await verifySessionToken(token), null)
  } finally {
    process.env.SESSION_SECRET = saved.s
    if (saved.n !== undefined) process.env.NEXTAUTH_SECRET = saved.n
  }
})
