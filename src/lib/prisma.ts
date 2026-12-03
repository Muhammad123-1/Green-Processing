import { PrismaClient } from '@prisma/client'
import {
  bumpCacheDomains,
  bumpMemoryCacheDomains,
  registerCachePrismaClient,
  resolveCacheDomainsForPrismaWrite,
} from './erpCache'

const WRITE_ACTIONS = new Set([
  'create',
  'createMany',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
])

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  prismaCacheMiddlewareAttached?: boolean
}

function createPrismaWithCacheHooks(): PrismaClient {
  const client =
    globalForPrisma.prisma ??
    new PrismaClient({
      log: ['error'],
    })

  registerCachePrismaClient(client)

  if (!globalForPrisma.prismaCacheMiddlewareAttached) {
    globalForPrisma.prismaCacheMiddlewareAttached = true
    client.$use(async (params, next) => {
      if (!WRITE_ACTIONS.has(params.action)) {
        return next(params)
      }

      const result = await next(params)
      const domains = resolveCacheDomainsForPrismaWrite(params.model, params.args)
      if (domains.length > 0) {
        bumpMemoryCacheDomains(domains)
        if (params.runInTransaction) {
          setTimeout(() => {
            void bumpCacheDomains(domains, { client }).catch(() => {})
          }, 0)
        } else {
          await bumpCacheDomains(domains, { client }).catch(() => {})
        }
      }

      return result
    })
  }

  return client
}

export const prisma = createPrismaWithCacheHooks()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
