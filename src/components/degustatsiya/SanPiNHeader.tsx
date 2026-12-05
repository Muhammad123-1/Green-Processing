'use client'

import React from 'react'
import Link from 'next/link'
import { useLanguage } from '@/components/providers/LanguageProvider'

export interface SanPiNHeaderProps {
  activeTab: 'degustatsiya' | 'first-aid' | 'drivers-medical' | 'medosmotr'
}

/** Plain, large tabs between the SanPiN journals (no icons, no gradients). */
export function SanPiNHeader({ activeTab }: SanPiNHeaderProps) {
  const { formatDual } = useLanguage()
  const tabs: Array<{ key: SanPiNHeaderProps['activeTab']; href: string; label: string }> = [
    { key: 'degustatsiya', href: '/degustatsiya', label: formatDual('Oshxona (brakeraj)', 'Кухня (бракераж)', 'Kitchen') },
    { key: 'first-aid', href: '/first-aid', label: formatDual('Birinchi yordam', 'Первая помощь', 'First aid') },
    { key: 'drivers-medical', href: '/drivers-medical', label: formatDual("Haydovchilar ko'rigi", 'Осмотр водителей', 'Drivers check') },
    { key: 'medosmotr', href: '/medosmotr', label: formatDual('Medosmotr', 'Медосмотр', 'Medical exams') },
  ]
  return (
    <nav aria-label="SanPiN" className="no-print max-w-5xl mx-auto mb-6 flex flex-wrap gap-2 border-b-2 border-slate-200 dark:border-slate-700 pb-3">
      {tabs.map((tab) => {
        const active = tab.key === activeTab
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex items-center min-h-9 px-3.5 rounded-lg text-sm font-semibold ${
              active
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
