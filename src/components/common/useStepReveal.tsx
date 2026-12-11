'use client'

import React, { useEffect, useRef, useState } from 'react'

/**
 * Shows a long list a few at a time: the first `step` items, then `step` more each time the end of
 * the list scrolls into view. `resetKey` starts over (another period, filter …).
 */
export function useStepReveal(total: number, step = 5, resetKey: unknown = total) {
  const [count, setCount] = useState(step)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => setCount(step), [resetKey, step])

  useEffect(() => {
    const el = ref.current
    if (!el || count >= total) return
    const io = new IntersectionObserver((items) => {
      if (items.some((i) => i.isIntersecting)) setCount((c) => Math.min(total, c + step))
    }, { rootMargin: '200px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [count, total, step])

  const more = total - Math.min(count, total)
  /** put it right after the list: it loads the next step when it comes into view */
  const sentinel =
    more > 0 ? (
      <div ref={ref} className="flex items-center justify-center py-3 text-[11px] font-semibold text-slate-400">
        <button type="button" onClick={() => setCount((c) => Math.min(total, c + step))} className="rounded-lg px-3 py-1 hover:bg-slate-100 dark:hover:bg-dark-800">
          + {Math.min(step, more)} / {more}
        </button>
      </div>
    ) : null

  return { count: Math.min(count, total), sentinel }
}
