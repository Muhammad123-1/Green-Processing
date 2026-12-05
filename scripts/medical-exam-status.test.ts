import test from 'node:test'
import assert from 'node:assert/strict'
import { addMonthsYmd, elapsedMonthsDays, medicalExamStatus, parseExamDate } from '../src/lib/medicalExamStatus'

test('6-month cycle: green, yellow at 4.5 months, red at 5, expired at 6', () => {
  const last = '2026-06-10'
  assert.equal(medicalExamStatus(last, '2026-10-24'), 'GREEN') // 4 months 14 days
  assert.equal(medicalExamStatus(last, '2026-10-25'), 'YELLOW') // 4 months 15 days
  assert.equal(medicalExamStatus(last, '2026-11-09'), 'YELLOW')
  assert.equal(medicalExamStatus(last, '2026-11-10'), 'RED') // 5 months
  assert.equal(medicalExamStatus(last, '2026-12-09'), 'RED')
  assert.equal(medicalExamStatus(last, '2026-12-10'), 'EXPIRED') // 6 months
})

test('no date or a future date is not treated as a valid exam', () => {
  assert.equal(medicalExamStatus(null, '2026-12-05'), 'NO_DATE')
  assert.equal(medicalExamStatus('2027-04-16', '2026-12-05'), 'NO_DATE')
})

test('month arithmetic matches PostgreSQL (end of month is clamped)', () => {
  assert.equal(addMonthsYmd('2026-08-31', 6), '2027-02-28')
  assert.equal(addMonthsYmd('2026-12-23', -6), '2026-06-23')
  assert.equal(addMonthsYmd('2026-06-10', 4, 15), '2026-10-25')
})

test('elapsed time is shown as months and days', () => {
  assert.deepEqual(elapsedMonthsDays('2026-06-10', '2026-11-25'), { months: 5, days: 15 })
  assert.equal(elapsedMonthsDays('2026-12-10', '2026-12-05'), null)
})

test('imported Excel dates are parsed strictly', () => {
  assert.equal(parseExamDate('13.11.2026г'), '2026-11-13')
  assert.equal(parseExamDate('3.11.2026г'), '2026-11-03')
  assert.equal(parseExamDate('2026-11-13'), '2026-11-13')
  assert.equal(parseExamDate('31.02.2026'), null)
  assert.equal(parseExamDate(''), null)
})
