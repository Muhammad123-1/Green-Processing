import test from 'node:test'
import assert from 'node:assert/strict'
import { addMonthsYmd, elapsedMonthsDays, medicalExamStatus, parseExamDate } from '../src/lib/medicalExamStatus'

test('6-month cycle: no yellow stage, light red at 5 months, overdue at 6', () => {
  const last = '2026-06-10'
  assert.equal(medicalExamStatus(last, '2026-10-25'), 'GREEN') // 4.5 months: no longer a separate stage
  assert.equal(medicalExamStatus(last, '2026-11-09'), 'GREEN') // a day before 5 months
  assert.equal(medicalExamStatus(last, '2026-11-10'), 'RED') // 5 months
  assert.equal(medicalExamStatus(last, '2026-12-09'), 'RED')
  assert.equal(medicalExamStatus(last, '2026-12-10'), 'EXPIRED') // 6 months
})

test('no date has no status; a future date set by the nurse is counted from that date', () => {
  assert.equal(medicalExamStatus(null, '2026-12-05'), 'NO_DATE')
  assert.equal(medicalExamStatus('2027-04-16', '2026-12-05'), 'GREEN')
  assert.equal(medicalExamStatus('2027-04-16', '2027-09-16'), 'RED') // 5 months after the set date
  assert.equal(medicalExamStatus('2027-04-16', '2027-10-16'), 'EXPIRED') // 6 months after the set date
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
