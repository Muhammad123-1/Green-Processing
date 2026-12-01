import * as fs from 'fs'
import * as path from 'path'
import { prisma } from '../src/lib/prisma'
import {
  buildSupplyOverviewWithAlerts,
  loadSupplyAnalyticsData,
} from '../src/lib/supplyAnalyticsService'
import { loadSupplyDemandPlan } from '../src/lib/supplyDemandService'
import { tashkentDate } from '../src/lib/reportPeriod'

async function main() {
  const todayStr = tashkentDate()
  console.log(`Running strictly READ-ONLY Supply verification at ${todayStr}...`)

  const [demand, analyticsAllYtd, analyticsTomatoYtd, overview] = await Promise.all([
    loadSupplyDemandPlan({ needDate: todayStr }),
    loadSupplyAnalyticsData({ from: `${todayStr.slice(0, 4)}-01-01`, to: todayStr }),
    loadSupplyAnalyticsData({ from: `${todayStr.slice(0, 4)}-01-01`, to: todayStr, canonicalId: 'prod_tomato' }),
    buildSupplyOverviewWithAlerts(todayStr),
  ])

  const snapshot = {
    verifiedAt: new Date().toISOString(),
    todayTashkent: todayStr,
    readOnlyGuarantee: true,
    demandPlan: {
      totalRows: demand.rows.length,
      dependencyStatus: demand.dependencyStatus,
      statusDistribution: demand.rows.reduce<Record<string, number>>((acc, r) => {
        acc[r.stockStatus] = (acc[r.stockStatus] || 0) + 1
        return acc
      }, {}),
    },
    analytics2026Ytd: {
      kpis: analyticsAllYtd.kpis,
      suppliersCount: analyticsAllYtd.suppliers.length,
      abcTotalVerifiedValueUzs: analyticsAllYtd.abcAnalysis.totalVerifiedValue,
      abcTop5: analyticsAllYtd.abcAnalysis.rows.slice(0, 5),
      tomatoSupplierComparisonTop5: analyticsTomatoYtd.supplierComparison.slice(0, 5),
      finance: {
        openPoCommitmentsByCurrency: analyticsAllYtd.finance.openPoCommitmentsByCurrency,
        verifiedReceiptValueUzs: analyticsAllYtd.finance.verifiedReceiptValueUzs,
        invoicedTotalUzs: analyticsAllYtd.finance.invoicedTotalUzs,
        invoicePaidTotalUzs: analyticsAllYtd.finance.invoicePaidTotalUzs,
        cashExpenseTransactionsTotalUzs: analyticsAllYtd.finance.cashExpenseTransactionsTotalUzs,
        budgetsCount: analyticsAllYtd.finance.budgets.length,
        invoicesCount: analyticsAllYtd.finance.invoices.length,
      },
    },
    overviewAlertsCount: overview.alerts.length,
    sampleAlerts: overview.alerts.slice(0, 5),
  }

  const outPath = path.join(process.cwd(), 'docs', 'supply-module-verification.json')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf-8')
  console.log(`Saved Supply verification snapshot to ${outPath}`)
  console.log(JSON.stringify(snapshot, null, 2))
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
