import { makeJournalRoute } from '@/lib/sanpinJournalRoute'
import { canUseKitchenJournals, parseBrakerage } from '@/lib/sanpinJournals'

// Kitchen brakerage journal (organoleptic assessment of every dish)
const route = makeJournalRoute({
  model: 'kitchenBrakerageLog',
  canUse: canUseKitchenJournals,
  parse: (body, partial) => parseBrakerage(body, partial),
  label: 'brakerage log',
})

export const GET = route.GET
export const POST = route.POST
export const PUT = route.PUT
export const DELETE = route.DELETE
