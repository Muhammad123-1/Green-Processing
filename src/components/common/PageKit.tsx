'use client'

/**
 * Shared page building blocks in the style of the warehouse (WMS) page: a header card with a
 * section chip, KPI cards with a tinted icon, section cards and small status badges.
 */
import React from 'react'
import type { LucideIcon } from 'lucide-react'

export type Tone = 'blue' | 'emerald' | 'amber' | 'red' | 'indigo' | 'slate'

const TONE: Record<Tone, { text: string; icon: string; glow: string; badge: string; hover: string }> = {
  blue: { text: 'text-blue-600 dark:text-blue-400', icon: 'bg-blue-500/15 border-blue-500/30 text-blue-600 dark:text-blue-400', glow: 'bg-blue-500/10', badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/50', hover: 'hover:border-blue-400/60' },
  emerald: { text: 'text-emerald-600 dark:text-emerald-400', icon: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400', glow: 'bg-emerald-500/10', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50', hover: 'hover:border-emerald-400/60' },
  amber: { text: 'text-amber-600 dark:text-amber-400', icon: 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400', glow: 'bg-amber-500/10', badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50', hover: 'hover:border-amber-400/60' },
  red: { text: 'text-red-600 dark:text-red-400', icon: 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400', glow: 'bg-red-500/10', badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50', hover: 'hover:border-red-400/60' },
  indigo: { text: 'text-indigo-600 dark:text-indigo-400', icon: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-600 dark:text-indigo-400', glow: 'bg-indigo-500/10', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/50', hover: 'hover:border-indigo-400/60' },
  slate: { text: 'text-slate-600 dark:text-slate-300', icon: 'bg-slate-500/10 border-slate-500/20 text-slate-600 dark:text-slate-300', glow: 'bg-slate-500/5', badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-dark-800 dark:text-slate-300 dark:border-dark-700', hover: 'hover:border-slate-400/60' },
}

export function PageHeader({ chip, chipIcon: ChipIcon, title, tone = 'emerald', actions, children }: {
  chip: string
  chipIcon: LucideIcon
  title: string
  tone?: Tone
  actions?: React.ReactNode
  children?: React.ReactNode
}) {
  const c = TONE[tone]
  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:p-6 md:p-7">
      <div className={`pointer-events-none absolute right-0 top-0 h-80 w-80 -translate-y-1/2 translate-x-1/2 rounded-full blur-3xl ${c.glow}`} />
      <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <span className={`mb-2 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${c.badge}`}>
            <ChipIcon size={14} /> {chip}
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white md:text-3xl">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="relative z-10 mt-4">{children}</div>}
    </div>
  )
}

export function StatCard({ label, value, sub, icon: Icon, tone = 'slate', onClick, valueTone }: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  icon: LucideIcon
  tone?: Tone
  /** colour the value itself (e.g. red when something needs attention) */
  valueTone?: Tone
  onClick?: () => void
}) {
  const c = TONE[tone]
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm dark:border-dark-750 dark:bg-dark-900 sm:rounded-3xl sm:p-5 ${onClick ? `cursor-pointer transition-all hover:-translate-y-0.5 ${c.hover}` : ''}`}
    >
      <div className={`absolute right-0 top-0 h-24 w-24 -translate-y-1/2 translate-x-1/2 rounded-full blur-xl ${c.glow}`} />
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className={`mb-1 block text-[10px] font-bold uppercase tracking-wider sm:text-[11px] ${c.text}`}>{label}</span>
          <div className={`text-xl font-black sm:text-2xl ${valueTone ? TONE[valueTone].text : 'text-slate-900 dark:text-white'}`}>{value}</div>
          {sub && <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">{sub}</div>}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border sm:h-11 sm:w-11 sm:rounded-2xl ${c.icon}`}>
          <Icon size={20} />
        </div>
      </div>
    </Tag>
  )
}

export function SectionCard({ title, icon: Icon, tone = 'slate', actions, children, flush }: {
  title: React.ReactNode
  icon?: LucideIcon
  tone?: Tone
  actions?: React.ReactNode
  children: React.ReactNode
  /** no inner padding: for edge-to-edge tables */
  flush?: boolean
}) {
  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-dark-750 dark:bg-dark-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-dark-800 sm:px-5">
        <h2 className="flex items-center gap-2.5 font-bold text-slate-900 dark:text-white">
          {Icon && (
            <span className={`flex h-8 w-8 items-center justify-center rounded-xl border ${TONE[tone].icon}`}>
              <Icon size={16} />
            </span>
          )}
          {title}
        </h2>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className={flush ? '' : 'p-4 sm:p-5'}>{children}</div>
    </div>
  )
}

export function Badge({ tone = 'slate', children, icon: Icon }: { tone?: Tone; children: React.ReactNode; icon?: LucideIcon }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TONE[tone].badge}`}>
      {Icon && <Icon size={12} />}
      {children}
    </span>
  )
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-dark-800">
        <Icon size={22} />
      </div>
      <div className="font-semibold text-slate-700 dark:text-slate-200">{title}</div>
      {children && <div className="max-w-md text-sm text-slate-500">{children}</div>}
    </div>
  )
}

/** Pill tabs with a count, as on the warehouse page. */
export function PillTabs<T extends string>({ tabs, value, onChange }: {
  tabs: { id: T; label: string; icon?: LucideIcon; count?: number; alert?: boolean }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all ${
              on ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-dark-700 dark:bg-dark-900 dark:text-slate-300'
            }`}
          >
            {t.icon && <t.icon size={14} />}
            {t.label}
            {t.count != null && (
              <span className={`rounded-full px-1.5 text-[10px] ${on ? 'bg-white/25' : t.alert && t.count > 0 ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-slate-100 text-slate-500 dark:bg-dark-800'}`}>{t.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export const TH = 'px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500'
export const TD = 'px-4 py-3'
export const THEAD = 'bg-slate-50 dark:bg-dark-850'
export const TR = 'border-t border-slate-100 dark:border-dark-800'
