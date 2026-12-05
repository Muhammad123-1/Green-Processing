import { makeJournalRoute } from '@/lib/sanpinJournalRoute'
import { canUseFirstAidJournal, parseFirstAid } from '@/lib/sanpinJournals'

// First aid journal (was browser-only localStorage)
const route = makeJournalRoute({
  model: 'firstAidLog',
  canUse: canUseFirstAidJournal,
  parse: (body, partial) => parseFirstAid(body, partial),
  label: 'first aid log',
  tracksAuthor: true,
})

export const GET = route.GET
export const POST = route.POST
export const PUT = route.PUT
export const DELETE = route.DELETE
