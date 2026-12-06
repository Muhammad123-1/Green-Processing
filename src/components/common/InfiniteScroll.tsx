'use client'

/**
 * Long lists load 25 rows at a time: the next 25 are shown when the user scrolls to the end.
 *  - useVisibleCount(resetKey): how many rows to show; resets to 25 when resetKey changes (filter, search, sort)
 *  - <ScrollSentinel />: put it after the rows; it asks for more when it comes into view
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'

export const SCROLL_PAGE = 25

export function useVisibleCount(resetKey: unknown, total: number, step = SCROLL_PAGE) {
  const [count, setCount] = useState(step)
  useEffect(() => setCount(step), [resetKey, step])
  const more = useCallback(() => setCount((c) => Math.min(Math.max(total, step), c + step)), [total, step])
  return { visible: count, hasMore: count < total, more }
}

export function ScrollSentinel({ hasMore, onMore, loading = false, shown, total, label = 'Jami' }: {
  hasMore: boolean
  onMore: () => void
  loading?: boolean
  shown?: number
  total?: number
  label?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef(onMore)
  cb.current = onMore
  useEffect(() => {
    const el = ref.current
    if (!el || !hasMore || loading) return
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && cb.current(), { rootMargin: '240px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loading, shown])
  return (
    <div ref={ref} className="py-3 text-center text-xs text-slate-500">
      {loading ? 'Yuklanmoqda…' : hasMore ? '↓' : ''}
      {total != null && shown != null && !hasMore && total > 0 ? `${label}: ${total}` : ''}
    </div>
  )
}
