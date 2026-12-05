import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canUseDriverExamJournal,
  canUseFirstAidJournal,
  canUseKitchenJournals,
  isBloodPressure,
  isBodyTemp,
  isPulse,
  nextOrderNumber,
  parseBrakerage,
  parseDriverExam,
  parseFirstAid,
  parseFoodSample,
  tashkentToday,
} from '../src/lib/sanpinJournals'

const driver = {
  date: '2026-12-05',
  driverName: 'Пулатов Миркомил Мирзарахим угли',
  complaints: "yo'q",
  pulse: '76',
  bodyTemp: '36,6',
  bloodPressure: '120/80',
  breathAlcohol: 'NOT_DETECTED',
  result: 'ALLOWED',
}

test('driver check: every measurement must be entered — nothing is assumed healthy', () => {
  for (const field of ['complaints', 'pulse', 'bodyTemp', 'bloodPressure', 'breathAlcohol', 'result']) {
    const r = parseDriverExam({ ...driver, [field]: '' })
    assert.equal(r.ok, false, field)
  }
  const ok = parseDriverExam(driver)
  assert.ok(ok.ok)
  if (ok.ok) assert.equal(ok.value.bodyTemp, '36.6')
})

test('driver check: alcohol detected can never be cleared for a trip', () => {
  assert.equal(parseDriverExam({ ...driver, breathAlcohol: 'DETECTED' }).ok, false)
  assert.ok(parseDriverExam({ ...driver, breathAlcohol: 'DETECTED', result: 'NOT_ALLOWED' }).ok)
  // an edit that only flips the result is checked against the stored alcohol result
  assert.equal(parseDriverExam({ result: 'ALLOWED' }, true, { breathAlcohol: 'DETECTED' }).ok, false)
})

test('driver check: implausible vital signs are rejected', () => {
  assert.ok(isPulse('76') && isPulse('76-78'))
  assert.equal(isPulse('7'), false)
  assert.equal(isPulse('abc'), false)
  assert.ok(isBodyTemp('36.6') && isBodyTemp('36,6'))
  assert.equal(isBodyTemp('63.6'), false)
  assert.ok(isBloodPressure('120/80'))
  assert.equal(isBloodPressure('80/120'), false)
  assert.equal(isBloodPressure('120-80'), false)
})

test('first aid: complaint, examination, aid and outcome are required', () => {
  const row = { date: '2026-12-05', time: '08:05', employeeName: 'Ali Valiyev', complaint: 'Bosh og‘rig‘i', nurseInspection: 'A/B 130/85, puls 80', aidProvided: 'Dam berildi', referralOrRelease: 'Ishga ruxsat' }
  assert.ok(parseFirstAid(row).ok)
  for (const f of ['employeeName', 'complaint', 'nurseInspection', 'aidProvided', 'referralOrRelease']) assert.equal(parseFirstAid({ ...row, [f]: ' ' }).ok, false, f)
  assert.equal(parseFirstAid({ ...row, time: '25:00' }).ok, false)
  assert.equal(parseFirstAid({ ...row, date: '2026-02-30' }).ok, false)
})

test('brakerage: the verdict and the assessment are not defaulted to "approved"', () => {
  const row = { date: '2026-12-05', mealName: 'Osh', prepTime: '09:10', organoleptic: "Ko'rinishi yaxshi", temperature: '+80°C', status: 'APPROVED' }
  assert.ok(parseBrakerage(row).ok)
  assert.equal(parseBrakerage({ ...row, status: undefined }).ok, false)
  assert.equal(parseBrakerage({ ...row, organoleptic: '' }).ok, false)
  assert.equal(parseBrakerage({ ...row, temperature: '' }).ok, false)
  // partial edit: only the fields sent are checked and changed; unknown fields are dropped
  const p = parseBrakerage({ notes: 'ok', createdAt: '1999-01-01' }, true)
  assert.ok(p.ok)
  if (p.ok) assert.deepEqual(Object.keys(p.value), ['notes'])
})

test('food sample: fridge temperature and times are required', () => {
  const row = { date: '2026-12-05', dishName: 'Osh', sampleTime: '09:05', sampleWeight: '100 g', containerCondition: 'Toza', fridgeTime: '09:15', fridgeTemp: '+4°C', expiryTime: '48 soat', responsiblePerson: 'Hamshira', status: 'APPROVED' }
  assert.ok(parseFoodSample(row).ok)
  assert.equal(parseFoodSample({ ...row, fridgeTemp: '' }).ok, false)
  assert.equal(parseFoodSample({ ...row, fridgeTime: '9' }).ok, false)
})

test('journal numbers continue after the largest one (no repeated № after a deletion)', () => {
  assert.equal(nextOrderNumber(null), 1)
  assert.equal(nextOrderNumber(3), 4)
})

test('Tashkent date rolls over at local midnight, not UTC', () => {
  assert.equal(tashkentToday(new Date('2026-12-04T19:30:00Z')), '2026-12-05') // 00:30 in Tashkent
})

test('permissions: journals are not open to every role', () => {
  assert.ok(canUseKitchenJournals('DEGUSTATION') && canUseKitchenJournals('KITCHEN'))
  assert.equal(canUseKitchenJournals('SUPPLIER'), false)
  assert.ok(canUseFirstAidJournal('DEGUSTATION'))
  assert.equal(canUseFirstAidJournal('KITCHEN'), false)
  assert.ok(canUseDriverExamJournal('LOGISTICS'))
  assert.equal(canUseDriverExamJournal('WAREHOUSE'), false)
})
