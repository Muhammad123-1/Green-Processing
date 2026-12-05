'use client'

import React from 'react'
import { FirstAidJournal } from '@/components/degustatsiya/journal/journals'

/** First aid journal (stored in the database; see src/components/degustatsiya/journal). */
export function FirstAidJournalView(_props: { isFullPage?: boolean } = {}) {
  return <FirstAidJournal />
}

export default FirstAidJournalView
