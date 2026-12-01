import * as fs from 'fs'
import * as path from 'path'
import { prisma } from '../src/lib/prisma'
import { runReadOnlyIntegrityAudit } from '../src/lib/dataIntegrityService'

async function main() {
  console.log('Running strictly READ-ONLY Duplicate & Data Integrity Audit across live Neon DB...')
  const result = await runReadOnlyIntegrityAudit()

  const outDir = path.join(process.cwd(), 'docs', 'integrity')
  fs.mkdirSync(outDir, { recursive: true })

  const dupEvidencePath = path.join(outDir, 'duplicate-evidence.json')
  const integrityPath = path.join(outDir, 'data-integrity-results.json')

  const dupPayload = {
    generatedAt: result.scannedAt,
    readOnlyGuarantee: true,
    totalConfirmedDuplicates: result.summary.totalConfirmedDuplicates,
    totalSuspiciousCandidates: result.summary.totalSuspiciousCandidates,
    duplicates: result.duplicates,
  }

  fs.writeFileSync(dupEvidencePath, JSON.stringify(dupPayload, null, 2), 'utf-8')
  fs.writeFileSync(integrityPath, JSON.stringify(result, null, 2), 'utf-8')

  console.log(`Saved duplicate evidence: ${dupEvidencePath}`)
  console.log(`Saved data integrity results: ${integrityPath}`)
  console.log(JSON.stringify(result.summary, null, 2))
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
