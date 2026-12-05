import { makeJournalRoute } from '@/lib/sanpinJournalRoute'
import { canUseKitchenJournals, parseFoodSample } from '@/lib/sanpinJournals'

// Daily food samples kept 48 hours
const route = makeJournalRoute({
  model: 'dailyFoodSampleLog',
  canUse: canUseKitchenJournals,
  parse: (body, partial) => parseFoodSample(body, partial),
  label: 'food sample',
})

export const GET = route.GET
export const POST = route.POST
export const PUT = route.PUT
export const DELETE = route.DELETE
