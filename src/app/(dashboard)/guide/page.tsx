import { BookOpen } from 'lucide-react'
import { getSession } from '@/app/actions/auth'
import GuideContent from '@/components/guide/GuideContent'
import { PRODUCTION_GUIDE } from '@/components/guide/productionGuide'
import { WAREHOUSE_GUIDE } from '@/components/guide/warehouseGuide'
import { DEGUSTATION_GUIDE } from '@/components/guide/degustationGuide'
import { DIRECTOR_GUIDE } from '@/components/guide/directorGuide'
import { SUPPLY_GUIDE } from '@/components/guide/supplyGuide'

const ALL_CHAPTERS = [DIRECTOR_GUIDE.id, PRODUCTION_GUIDE.id, WAREHOUSE_GUIDE.id, DEGUSTATION_GUIDE.id, SUPPLY_GUIDE.id]

/** Each role reads only its own department's chapter; management reads every chapter. */
const CHAPTERS_BY_ROLE: Record<string, string[]> = {
  ADMIN: ALL_CHAPTERS,
  DIRECTOR: ALL_CHAPTERS,
  WAREHOUSE_MANAGER: ['warehouse'],
  WAREHOUSE: ['warehouse'],
  PRODUCTION: ['production'],
  DEGUSTATION: ['degustation'],
  SUPPLY: ['supply'],
}

export default async function GuidePage({ searchParams }: { searchParams: Promise<{ ch?: string }> }) {
  const [session, params] = await Promise.all([getSession(), searchParams])
  const role = String(session?.role || '')
  const allowed = CHAPTERS_BY_ROLE[role] || []

  if (allowed.length === 0) {
    return (
      <div className="mx-auto max-w-3xl pt-10">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-dark-700 dark:bg-dark-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
            <BookOpen size={24} />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Qo&apos;llanma tayyorlanmoqda · Руководство готовится</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Bo&apos;limingiz uchun qo&apos;llanma tez orada qo&apos;shiladi. · Руководство для вашего отдела скоро появится.
          </p>
        </div>
      </div>
    )
  }

  // ?ch= may only pick among the chapters this role is allowed to read
  const initial = params?.ch && allowed.includes(params.ch) ? params.ch : allowed[0]
  const management = role === 'ADMIN' || role === 'DIRECTOR'
  return <GuideContent key={initial} chapterIds={allowed} initialChapter={initial} showUpcoming={management} />
}
