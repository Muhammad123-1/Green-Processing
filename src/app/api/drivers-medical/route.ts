import { makeJournalRoute } from '@/lib/sanpinJournalRoute'
import { canUseDriverExamJournal, parseDriverExam } from '@/lib/sanpinJournals'

// Drivers' pre-trip medical check (was browser-only localStorage)
const route = makeJournalRoute({
  model: 'driverTripExam',
  canUse: canUseDriverExamJournal,
  parse: (body, partial, existing) => parseDriverExam(body, partial, existing),
  label: 'driver trip exam',
  tracksAuthor: true,
})

export const GET = route.GET
export const POST = route.POST
export const PUT = route.PUT
export const DELETE = route.DELETE
