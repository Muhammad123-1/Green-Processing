import { getSession } from '@/app/actions/auth'
import GuideContent from '@/components/guide/GuideContent'

/** Opens the chapter for the user's own role first (?ch= overrides it). */
const CHAPTER_BY_ROLE: Record<string, string> = { WAREHOUSE: 'warehouse', PRODUCTION: 'production' }

export default async function GuidePage({ searchParams }: { searchParams: Promise<{ ch?: string }> }) {
  const [session, params] = await Promise.all([getSession(), searchParams])
  const initial = params?.ch || CHAPTER_BY_ROLE[String(session?.role || '')] || 'production'
  return <GuideContent key={initial} initialChapter={initial} />
}
