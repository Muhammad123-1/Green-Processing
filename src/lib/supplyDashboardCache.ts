import { bumpCacheDomains, getCachedComputed, WEEKLY_CACHE_TTL_MS } from './erpCache'
import { tashkentDate } from './reportPeriod'

// Shared 7-day domain-scoped cache for Supply Dashboard (/orders & /api/supply/dashboard)
const SUPPLY_DASHBOARD_KEY = 'supply:dashboard:v1'

let legacyFallback: { data: any; expiresAt: number } | null = null

export function getSupplyDashboardCache(): any | null {
  if (legacyFallback && Date.now() < legacyFallback.expiresAt) {
    return legacyFallback.data
  }
  return null
}

export function setSupplyDashboardCache(data: any) {
  legacyFallback = {
    data,
    expiresAt: Date.now() + WEEKLY_CACHE_TTL_MS,
  }
}

export function invalidateSupplyDashboardCache() {
  legacyFallback = null
  void bumpCacheDomains(['supply']).catch(() => {})
}

export async function getCachedSupplyDashboard<T>(
  compute: () => Promise<T>,
  forceFresh = false
): Promise<{ data: T; hit: boolean }> {
  // The payload contains day-dependent fields (DELAYED / today's deliveries), so the key is scoped to the
  // Tashkent business date; inspections feed accepted/rejected quantities, so that domain is a dependency too.
  const res = await getCachedComputed<T>(
    `${SUPPLY_DASHBOARD_KEY}:${tashkentDate()}`,
    ['supply', 'arrivals', 'expenses', 'products', 'acts', 'warehouse', 'inspections'],
    compute,
    { forceFresh }
  )
  legacyFallback = {
    data: res.data,
    expiresAt: Date.now() + WEEKLY_CACHE_TTL_MS,
  }
  return { data: res.data, hit: res.hit }
}
