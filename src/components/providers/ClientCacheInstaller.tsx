'use client'

import { installClientCache } from '@/lib/clientCache'

// Installed at module load (before any page effect runs its first fetch), browser only.
if (typeof window !== 'undefined') installClientCache()

/** Turns on the local GET /api cache for the dashboard (see src/lib/clientCache.ts). */
export default function ClientCacheInstaller() {
  return null
}
