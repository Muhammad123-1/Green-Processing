'use client'

import { useState, useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Bell, Sun, Moon, Globe, Menu, Type, Check, ChevronDown, Search } from 'lucide-react'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useLanguage, LANGUAGE_OPTIONS, DIRECTOR_LANGUAGE_OPTIONS, Language, DirectorLanguage } from '@/components/providers/LanguageProvider'
import { useSidebar } from '@/store/sidebar'
import NotificationCenter from './NotificationCenter'
import { pageTitle } from './navigation'
import { AnimatedDropdown } from '@/components/common/MotionComponents'

export default function Header({ userRole = '' }: { userRole?: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tab = searchParams ? searchParams.get('tab') : null
  const { theme, setTheme, fontSize, setFontSize } = useTheme()
  const { lang, setLang, t, formatDual } = useLanguage()
  const [mounted, setMounted] = useState(false)
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const langMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Close language dropdown when clicked outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])
  
  const title = pageTitle(pathname || '', tab, userRole.toUpperCase(), t as (key: any) => string, formatDual)

  const now = new Date()
  const dateLocale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ'

  const dateStr = now.toLocaleDateString(dateLocale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const { toggle } = useSidebar()

  const currentOption = LANGUAGE_OPTIONS.find(opt => opt.id === lang) || LANGUAGE_OPTIONS[0]

  const handleCycleLang = () => {
    const currentIndex = LANGUAGE_OPTIONS.findIndex(opt => opt.id === lang)
    const nextIndex = (currentIndex + 1) % LANGUAGE_OPTIONS.length
    setLang(LANGUAGE_OPTIONS[nextIndex].id)
  }

  return (
    <header className="h-16 border-b border-dark-700 bg-dark-900/80 backdrop-blur-sm flex items-center px-2.5 sm:px-4 md:px-6 gap-1.5 sm:gap-3 md:gap-4 flex-shrink-0 z-30">
      <button 
        onClick={toggle}
        className="md:hidden w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-dark-700 transition-colors"
      >
        <Menu size={20} />
      </button>

      <div className="flex-1 min-w-0 flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm sm:text-base font-bold text-white leading-tight truncate">{title}</h2>
        </div>

        {/* Global Search Bar */}
        <form 
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const q = fd.get('q')
            if (q) {
              window.location.href = `/warehouse?search=${encodeURIComponent(String(q))}`
            }
          }} 
          className="hidden md:flex relative ml-auto max-w-xs w-full mr-4"
        >
          <input 
            name="q"
            type="text" 
            placeholder={formatDual("Kuzatuv: Partiya, QR, Buyruq...", "Поиск: партия, QR, приказ...", "Trace: batch, QR, order...")} 
            className="w-full bg-dark-800 border border-dark-600 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all"
          />
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        </form>
      </div>

      <div className="hidden md:flex items-center gap-3 text-xs text-slate-400">
        <span className="capitalize">{mounted ? dateStr : ''}</span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        {/* Til tanlash tugmasi va Dropdown */}
        <div className="relative" ref={langMenuRef}>
          <div className="flex items-center rounded-xl bg-dark-700 hover:bg-dark-600 border border-dark-600 overflow-hidden shadow-sm">
            <button 
              onClick={handleCycleLang}
              className="h-9 px-2 sm:px-3 flex items-center justify-center gap-2 text-slate-300 hover:text-white 
                        transition-all duration-200 text-xs font-bold whitespace-nowrap active:scale-95"
              title="Tilni almashtirish (Bosganda keyingisiga o'tadi)"
            >
              <Globe size={14} className="text-emerald-400" />
              <span>{currentOption.short}</span>
            </button>
            <button
              onClick={() => setLangMenuOpen(prev => !prev)}
              className="h-9 px-1.5 border-l border-dark-600/80 text-slate-400 hover:text-white hover:bg-dark-600 transition-colors"
              title="Barcha tillar ro'yxati"
            >
              <ChevronDown size={14} className={`transition-transform duration-200 ${langMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Til dropdown menyusi */}
          <AnimatedDropdown isOpen={langMenuOpen} className="absolute right-0 mt-2 z-50">
            <div className="w-48 bg-dark-900 border border-dark-700 rounded-2xl p-1.5 shadow-2xl">
              <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-dark-750 mb-1">
                {formatDual('Tilni tanlang', 'Выберите язык', 'Select language')}
              </div>
              {LANGUAGE_OPTIONS.map((opt) => {
                const isSelected = opt.id === lang
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      setLang(opt.id)
                      setLangMenuOpen(false)
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                      isSelected 
                        ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30' 
                        : 'text-slate-300 hover:bg-dark-800 hover:text-white'
                    }`}
                  >
                    <div className="flex flex-col items-start text-left">
                      <span className="font-bold">{opt.badge}</span>
                      <span className="text-[10px] opacity-70 font-mono">{opt.short}</span>
                    </div>
                    {isSelected && <Check size={14} className="text-emerald-400 ml-2 flex-shrink-0" />}
                  </button>
                )
              })}
            </div>
          </AnimatedDropdown>
        </div>

        <NotificationCenter />

        <button 
          onClick={() => {
            const nextSize = fontSize === 'normal' ? 'large' : fontSize === 'large' ? 'xlarge' : 'normal'
            setFontSize(nextSize)
          }}
          className="h-9 px-2 rounded-xl bg-dark-700 hover:bg-dark-600 border border-dark-600 
                    hidden sm:flex items-center justify-center text-slate-400 hover:text-indigo-400 
                    transition-all duration-200 gap-1"
          title="Shrift o'lchamini o'zgartirish"
        >
          <Type size={16} />
          <span className="text-xs font-bold font-mono">
            {fontSize === 'normal' ? 'Aa' : fontSize === 'large' ? 'A++' : 'A+++'}
          </span>
        </button>

        <button 
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="w-9 h-9 rounded-xl bg-dark-700 hover:bg-dark-600 border border-dark-600 
                    flex items-center justify-center text-slate-400 hover:text-amber-400 
                    transition-all duration-200"
          title={theme === 'dark' ? "Tungi rejim (Qora)" : "Kunduzgi rejim (Oq)"}
        >
          {theme === 'dark' ? <Moon size={16} className="text-blue-400" /> : <Sun size={16} className="text-amber-400" />}
        </button>
      </div>
    </header>
  )
}
