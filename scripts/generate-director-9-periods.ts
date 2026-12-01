import { loadInventoryReport } from '../src/lib/inventoryReportService';
import { resolveReportPeriod } from '../src/lib/reportPeriod';
import * as fs from 'fs';
import * as path from 'path';

interface PeriodDef {
  key: string;
  label: string;
  params: { from?: string; to?: string; period?: string };
}

const periods: PeriodDef[] = [
  { key: 'today', label: 'Bugun', params: { period: 'today' } },
  { key: 'yesterday', label: 'Kecha', params: { period: 'yesterday' } },
  { key: 'week', label: 'Joriy hafta', params: { period: 'week' } },
  { key: 'lastWeek', label: 'O‘tgan hafta', params: { period: 'lastWeek' } },
  { key: 'month', label: 'Joriy oy', params: { period: 'month' } },
  { key: 'lastMonth', label: 'O‘tgan oy', params: { period: 'lastMonth' } },
  { key: 'year', label: 'Joriy yil', params: { period: 'year' } },
  { key: 'lastYear', label: 'O‘tgan yil', params: { period: 'lastYear' } },
  { key: '2027', label: '2027-yil', params: { from: '2027-01-01', to: '2027-12-31' } },
];

function fmtVal(val: number | null | undefined, isCurrency = false): string {
  if (val === null || val === undefined) return '—';
  if (isCurrency) {
    return val.toLocaleString('uz-UZ', { maximumFractionDigits: 2 });
  }
  return val.toLocaleString('uz-UZ', { maximumFractionDigits: 2 });
}

function fmtCoverage(weeks: number | null | undefined, days: number | null | undefined, state?: string): string {
  if (weeks === null || weeks === undefined) return '—';
  if (state === 'OUT_OF_STOCK' || weeks === 0) return 'Tugagan (0 k.)';
  return `${weeks.toFixed(1)} h. (${days !== null && days !== undefined ? Math.round(days) + ' k.' : '—'})`;
}

async function main() {
  const allResults: Record<string, any> = {};

  for (const p of periods) {
    console.log(`Processing period: ${p.key} (${p.label})...`);
    const resolved = resolveReportPeriod(p.params);
    const report = await loadInventoryReport(resolved);

    allResults[p.key] = {
      label: p.label,
      resolvedPeriod: resolved,
      hasData: report.hasData,
      itemCount: report.items.length,
      totals: report.totals,
      items: report.items.map(item => ({
        name: item.name,
        unit: item.unit,
        price: item.price,
        startStock: item.startStock,
        inflow: item.inflow,
        outflow: item.outflow,
        kitchenTransfer: item.kitchenTransfer,
        endStock: item.endStock,
        weeklyAvg: item.weeklyAvg,
        weeksRemaining: item.weeksRemaining,
        coverageDays: item.coverageDays,
        coverageState: item.coverageState,
        sum: item.sum,
        dataStatus: item.dataStatus,
        balanceSourceDate: item.balanceSourceDate,
        balanceSourceApproval: item.balanceSourceApproval,
        balanceSourceKind: item.balanceSourceKind,
        fifoLots: item.fifoLots,
      }))
    };
  }

  const outPath = path.join(__dirname, '../docs/inventory-phase4/director-9-periods-output.json');
  fs.writeFileSync(outPath, JSON.stringify(allResults, null, 2), 'utf-8');
  console.log(`Saved results to ${outPath}`);
}

main().catch(console.error);
