'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpen, ChefHat, LayoutDashboard, ChevronRight, Lightbulb, Lock, Truck, UtensilsCrossed, Warehouse, X, ZoomIn } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'
import type { GuideChapter, GuideShot, GuideText } from './guideTypes'
import { PRODUCTION_GUIDE } from './productionGuide'
import { WAREHOUSE_GUIDE } from './warehouseGuide'
import { DEGUSTATION_GUIDE } from './degustationGuide'
import { DIRECTOR_GUIDE } from './directorGuide'
import { SUPPLY_GUIDE } from './supplyGuide'

/** Written chapters, in menu order. */
const CHAPTERS: { chapter: GuideChapter; icon: typeof ChefHat }[] = [
  { chapter: DIRECTOR_GUIDE, icon: LayoutDashboard },
  { chapter: PRODUCTION_GUIDE, icon: ChefHat },
  { chapter: WAREHOUSE_GUIDE, icon: Warehouse },
  { chapter: DEGUSTATION_GUIDE, icon: UtensilsCrossed },
  { chapter: SUPPLY_GUIDE, icon: Truck },
]

/** Modules that will get their own chapter later. */
const UPCOMING: GuideText[] = [
  { uz: 'Sifat nazorati', ru: 'Контроль качества', en: 'Quality control' },
  { uz: 'Buxgalteriya', ru: 'Бухгалтерия', en: 'Accounting' },
]

/** Size follows the picture width (cqw of the nearest inline-size container): about 2.4 % of it. */
const PIN_STYLE = {
  inline: { width: 'clamp(13px, 2.4cqw, 24px)', height: 'clamp(13px, 2.4cqw, 24px)', fontSize: 'clamp(8px, 1.1cqw, 11px)' },
  zoom: { width: 'clamp(18px, 2.4cqw, 32px)', height: 'clamp(18px, 2.4cqw, 32px)', fontSize: 'clamp(10px, 1.3cqw, 14px)' },
}

function Pin({ x, y, n, size }: { x: number; y: number; n: number; size: keyof typeof PIN_STYLE }) {
  return (
    <span
      style={{ left: `${x}%`, top: `${y}%`, ...PIN_STYLE[size] }}
      className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-[115%] items-center justify-center rounded-full bg-rose-600 font-bold leading-none text-white shadow-md ring-1 ring-white sm:ring-2 dark:ring-dark-900"
    >
      {n}
    </span>
  )
}

function Shot({ shot, index, tr, onZoom }: { shot: GuideShot; index: number; tr: (t: GuideText) => string; onZoom: () => void }) {
  return (
    <figure className="space-y-3">
      <button
        type="button"
        onClick={onZoom}
        style={{ containerType: 'inline-size' }}
        className="group relative block w-full rounded-2xl border border-slate-200 bg-slate-100 shadow-sm dark:border-dark-700 dark:bg-dark-800"
        aria-label={tr(shot.caption)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shot.src} alt={tr(shot.caption)} loading={index === 0 ? 'eager' : 'lazy'} className="block w-full rounded-2xl" />
        {shot.pins.map((p) => (
          <Pin key={p.n} x={p.x} y={p.y} n={p.n} size="inline" />
        ))}
        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-lg bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
          <ZoomIn size={13} />
        </span>
      </button>
      <figcaption className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {tr(shot.caption)}
        <span className="sm:hidden"> · {tr({ uz: 'kattalashtirish uchun rasmga bosing', ru: 'нажмите на рисунок, чтобы увеличить', en: 'tap the picture to enlarge' })}</span>
      </figcaption>
      {shot.pins.length > 0 && (
        <ol className="grid gap-2 sm:grid-cols-2">
          {shot.pins.map((p) => (
            <li key={p.n} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-dark-700 dark:bg-dark-900">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[11px] font-bold text-white">{p.n}</span>
              <span className="text-slate-700 dark:text-slate-300">{tr(p.text)}</span>
            </li>
          ))}
        </ol>
      )}
    </figure>
  )
}

export default function GuideContent({
  chapterIds,
  initialChapter,
  showUpcoming,
}: {
  /** Chapters this user may read (at least one). */
  chapterIds: string[]
  initialChapter?: string
  /** Only management sees the list of chapters still to be written. */
  showUpcoming: boolean
}) {
  const { formatDual } = useLanguage()
  const tr = (t: GuideText) => formatDual(t.uz, t.ru, t.en)
  const chapters = CHAPTERS.filter((c) => chapterIds.includes(c.chapter.id))
  const [chapterId, setChapterId] = useState(
    chapters.some((c) => c.chapter.id === initialChapter) ? initialChapter! : chapters[0].chapter.id
  )
  const GUIDE = (chapters.find((c) => c.chapter.id === chapterId) || chapters[0]).chapter
  const [active, setActive] = useState(GUIDE.topics[0].id)
  const tocRef = useRef<HTMLDivElement>(null)

  // The contents list scrolls on its own: keep the current topic visible in it without moving the page.
  useEffect(() => {
    const box = tocRef.current
    const item = box?.querySelector<HTMLElement>(`[data-toc="${active}"]`)
    if (!box || !item) return
    const b = box.getBoundingClientRect()
    const r = item.getBoundingClientRect()
    if (r.top < b.top + 32) box.scrollTop -= b.top + 32 - r.top
    else if (r.bottom > b.bottom - 8) box.scrollTop += r.bottom - b.bottom + 8
  }, [active])
  const [zoom, setZoom] = useState<GuideShot | null>(null)

  const openChapter = (id: string) => {
    setChapterId(id)
    const ch = chapters.find((c) => c.chapter.id === id)?.chapter
    if (ch) setActive(ch.topics[0].id)
    window.history.replaceState(null, '', `/guide?ch=${id}`)
    document.getElementById('guide-top')?.scrollIntoView({ block: 'start' })
  }

  // Highlight the topic currently on screen in the table of contents.
  useEffect(() => {
    const els = GUIDE.topics.map((t) => document.getElementById(t.id)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (top) setActive(top.target.id)
      },
      { rootMargin: '-15% 0px -70% 0px' }
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [GUIDE])

  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoom])

  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div id="guide-top" className="mx-auto max-w-7xl scroll-mt-4 space-y-6 pb-16">
      {/* Title */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-dark-700 dark:bg-dark-900">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
            <BookOpen size={24} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {formatDual("Foydalanish qo'llanmasi", 'Руководство пользователя', 'User guide')}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {formatDual(
                "Har bir sahifa rasmlar bilan: qaysi tugma nima qiladi, ish qaysi tartibda bajariladi va qanday imkoniyatlar bor. Rasmdagi raqamlar pastdagi izohlarga mos keladi; rasmni kattalashtirish uchun ustiga bosing.",
                'Каждая страница с иллюстрациями: что делает каждая кнопка, в каком порядке выполняется работа и какие есть возможности. Цифры на рисунке соответствуют пояснениям под ним; нажмите на рисунок, чтобы увеличить.',
                'Every page with screenshots: what each button does, the order of work and the features available. Numbers on a picture match the notes below it; click a picture to enlarge it.'
              )}
            </p>
          </div>
        </div>
        <div className={`mt-5 flex flex-wrap gap-2 ${chapters.length < 2 && !showUpcoming ? 'hidden' : ''}`}>
          {chapters.map(({ chapter, icon: Icon }) => (
            <button
              key={chapter.id}
              type="button"
              onClick={() => openChapter(chapter.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                chapter.id === GUIDE.id
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 dark:border-dark-700 dark:text-slate-300 dark:hover:bg-dark-800'
              }`}
            >
              <Icon size={14} /> {tr(chapter.title)}
            </button>
          ))}
          {showUpcoming && UPCOMING.map((m) => (
            <span key={m.en} className="flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-400 dark:border-dark-600">
              <Lock size={12} /> {tr(m)} · {formatDual('tez orada', 'скоро', 'coming soon')}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Table of contents */}
        <nav className="lg:sticky lg:top-4 lg:self-start">
          <div
            ref={tocRef}
            className="max-h-[45vh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-3 lg:max-h-[calc(100vh-6.5rem)] dark:border-dark-700 dark:bg-dark-900"
          >
            <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{tr(GUIDE.title)}</p>
            <ol className="space-y-0.5">
              {GUIDE.topics.map((t, i) => (
                <li key={t.id}>
                  <button
                    type="button"
                    data-toc={t.id}
                    onClick={() => go(t.id)}
                    className={`flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm transition ${
                      active === t.id
                        ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-dark-800 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-dark-800'
                    }`}
                  >
                    <span className="w-5 shrink-0 text-xs text-slate-400">{i + 1}.</span>
                    <span className="flex-1">{tr(t.title)}</span>
                    {active === t.id && <ChevronRight size={14} />}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          {/* Daily order of work */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-dark-700 dark:bg-dark-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr(GUIDE.flowTitle)}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{tr(GUIDE.intro)}</p>
            <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {GUIDE.flow.map((f, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => go(f.topic)}
                    className="flex h-full w-full gap-3 rounded-2xl border border-slate-200 p-3 text-left text-sm transition hover:border-blue-300 hover:bg-blue-50/40 dark:border-dark-700 dark:hover:border-blue-700 dark:hover:bg-dark-800"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{i + 1}</span>
                    <span className="text-slate-700 dark:text-slate-300">{tr(f.text)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          {GUIDE.topics.map((t, i) => (
            <section key={t.id} id={t.id} className="scroll-mt-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-dark-700 dark:bg-dark-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    {formatDual('Bo‘lim', 'Раздел', 'Section')} {i + 1}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{tr(t.title)}</h2>
                  <p className="mt-1 text-xs text-slate-400">{tr(t.where)}</p>
                </div>
                <Link
                  href={t.href}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-dark-700 dark:text-slate-200 dark:hover:bg-dark-800"
                >
                  {formatDual('Sahifani ochish', 'Открыть страницу', 'Open page')} <ArrowRight size={15} />
                </Link>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{tr(t.intro)}</p>

              {t.steps.length > 0 && (
                <div className="mt-4 rounded-2xl bg-slate-50 p-4 dark:bg-dark-850">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{formatDual('Ish tartibi', 'Порядок работы', 'How to')}</p>
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                    {t.steps.map((s, k) => <li key={k}>{tr(s)}</li>)}
                  </ol>
                </div>
              )}

              <div className="mt-6 space-y-8">
                {t.shots.map((s, k) => (
                  <Shot key={s.src} shot={s} index={i + k} tr={tr} onZoom={() => setZoom(s)} />
                ))}
              </div>

              {t.tips.length > 0 && (
                <div className="mt-6 space-y-2">
                  {t.tips.map((tip, k) => (
                    <div key={k} className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                      <Lightbulb size={16} className="mt-0.5 shrink-0" />
                      <span>{tr(tip)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>

      {zoom && (
        <div onClick={() => setZoom(null)} className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-sm sm:p-4">
          <button type="button" onClick={() => setZoom(null)} className="absolute right-4 top-4 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20" aria-label="close">
            <X size={20} />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="max-h-full w-full max-w-[1440px] overflow-auto overscroll-contain">
            {/* room above the picture for the numbers of the topmost points */}
            <div className="min-w-[880px] pt-8 sm:min-w-0">
              <div className="relative" style={{ containerType: 'inline-size' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={zoom.src} alt={tr(zoom.caption)} className="block w-full rounded-xl" />
                {zoom.pins.map((p) => (
                  <Pin key={p.n} x={p.x} y={p.y} n={p.n} size="zoom" />
                ))}
              </div>
            </div>
          </div>
          <span className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-white sm:hidden">
            {tr({ uz: '← Rasmni barmoq bilan suring →', ru: '← Двигайте рисунок пальцем →', en: '← Drag the picture with a finger →' })}
          </span>
        </div>
      )}
    </div>
  )
}
