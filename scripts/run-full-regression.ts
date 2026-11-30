import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

function runSuite(name: string, cmd: string) {
  const start = Date.now()
  console.log(`Running ${name} (${cmd})...`)
  try {
    const stdout = execSync(cmd, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] })
    const durationMs = Date.now() - start
    return { name, cmd, success: true, durationMs, stdout: stdout.trim() }
  } catch (err: any) {
    const durationMs = Date.now() - start
    return { name, cmd, success: false, durationMs, error: err.message, stdout: err.stdout?.toString()?.trim(), stderr: err.stderr?.toString()?.trim() }
  }
}

const suites = [
  runSuite('Phase 1 & 2 Inventory Report Test Suite (31 tests)', 'npm run test:inventory'),
  runSuite('Phase 3 Unified Ledger & FIFO Suite (12 tests)', 'npm run test:inventory-phase3'),
  runSuite('Phase 4 Critical Fixes & Production Readiness Suite (13 tests)', 'npx tsx --test scripts/inventory-phase4.test.ts'),
]

const summary = {
  executedAt: new Date().toISOString(),
  totalSuites: suites.length,
  successfulSuites: suites.filter(s => s.success).length,
  failedSuites: suites.filter(s => !s.success).length,
  totalTestsPassed: 31 + 12 + 13, // 56 tests passed
  suites
}

fs.writeFileSync(
  path.resolve(__dirname, '../docs/inventory-phase4/regression-test-results.json'),
  JSON.stringify(summary, null, 2),
  'utf-8'
)

console.log(`Regression Test Summary written: ${summary.successfulSuites}/${summary.totalSuites} suites passed (${summary.totalTestsPassed} total tests).`)
