'use client'

import React, { useMemo, Suspense } from 'react'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Archive, 
  BookOpen,
  LayoutDashboard,
  ClipboardList,
  CalendarCheck,
  History,
  Package,
  Truck,
  BarChart3,
  Settings,
  Users,
  UserCheck,
  Database,
  FileSpreadsheet,
  FileSignature,
  ChevronRight,
  LogOut,
  ShoppingCart,
  ChefHat,
  MessageSquare,
  ShieldAlert,
  DollarSign,
  Briefcase,
  Activity,
  Utensils,
  UtensilsCrossed,
  HeartPulse,
  ClipboardCheck,
  CheckCircle2,
  Table2,
  FlaskConical,
  Thermometer,
  ArrowUpRight,
  ArrowDownLeft,
  Boxes,
  HelpCircle,
  Target,
  LayoutGrid
 } from 'lucide-react'
import { logout as serverLogout } from '@/app/actions/auth'
import { clearClientCache } from '@/lib/clientCache'

// Local cached API responses belong to the signed-in user: wipe them before signing out.
const logout = async () => {
  await clearClientCache().catch(() => {})
  await serverLogout()
}
import { useLanguage } from '@/components/providers/LanguageProvider'
import { useSidebar } from '@/store/sidebar'
import { useChatBadge } from '@/store/chatBadge'

const navSections = [
  {
    key: 'navMain',
    title: 'Asosiy',
    items: [
      { key: 'dashboard', href: '/dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL'] },
      { key: 'director', href: '/director', icon: LayoutDashboard, roles: ['ADMIN', 'DIRECTOR'] },
      { key: 'planForecastActual', href: '/director/plan-forecast-actual', icon: Target, roles: ['ADMIN', 'DIRECTOR'] },
      { key: 'directorCharts', href: '/director/charts', icon: BarChart3, roles: ['ADMIN', 'DIRECTOR'] },
      { key: 'surveys', href: '/surveys', icon: HelpCircle, roles: ['ADMIN', 'QUALITY_CONTROL'] },
    ]
  },
  {
    key: 'navQC',
    title: 'Sifat Nazorati (QC)',
    items: [
      { key: 'newInspection', href: '/inspections/new', icon: ClipboardList, roles: ['ADMIN', 'QUALITY_CONTROL'] },
      { key: 'inspections', href: '/inspections', icon: History, roles: ['ADMIN', 'QUALITY_CONTROL'] },
      { key: 'incomingActs', href: '/incoming-acts', icon: FileSpreadsheet, roles: ['ADMIN', 'QUALITY_CONTROL', 'INSPECTOR'] },
      { key: 'qualityActs', href: '/quality-acts', icon: FileSignature, roles: ['ADMIN', 'QUALITY_CONTROL', 'WAREHOUSE_MANAGER', 'WAREHOUSE', 'PRODUCTION'] },
      { key: 'disinfectionIncoming', href: '/incoming-acts/disinfection', icon: FlaskConical, roles: ['ADMIN', 'QUALITY_CONTROL', 'INSPECTOR'] },
    ]
  },
  {
    key: 'navInspector',
    title: 'Nazoratchi (Inspector)',
    items: [
      { key: 'inspector', href: '/inspector', icon: ClipboardCheck, roles: ['ADMIN', 'INSPECTOR'] },
    ]
  },
  {
    key: 'navWarehouse',
    title: 'Omborxona',
    items: [
      { key: 'prihod', href: '/inbound', icon: ArrowDownLeft, roles: ['ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE'] },
      { key: 'rashod', href: '/outbound', icon: ArrowUpRight, roles: ['ADMIN', 'WAREHOUSE'] },
      // the Zavsklad's page: Supply, management and accounting follow everything on the Supply page
      { key: 'receiving', href: '/receiving', icon: ClipboardList, roles: ['ADMIN', 'WAREHOUSE_MANAGER'] },
      { key: 'gp', href: '/finished-goods', icon: Boxes, roles: ['ADMIN', 'WAREHOUSE'] },
      { key: 'products', href: '/products', icon: Package, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'SUPPLY', 'WAREHOUSE_MANAGER', 'WAREHOUSE'] },
      { key: 'kitchen', href: '/kitchen', icon: Utensils, roles: ['ADMIN', 'KITCHEN', 'HR'] },
    ]
  },
  {
    key: 'navProduction',
    title: 'Ishlab chiqarish',
    items: [
      { key: 'dailyPlan', href: '/daily-plan', icon: CalendarCheck, roles: ['ADMIN', 'PRODUCTION', 'SUPPLY', 'WAREHOUSE', 'TECHNOLOGY'] },
      { key: 'production', href: '/production', icon: ChefHat, roles: ['ADMIN', 'DIRECTOR', 'PRODUCTION'] },
      { key: 'productionJournals', href: '/production/journals', icon: ClipboardCheck, roles: ['ADMIN', 'PRODUCTION', 'QUALITY_CONTROL', 'INSPECTOR'] },
      { key: 'dailyChecklist', href: '/production/daily-checklist', icon: CheckCircle2, roles: ['ADMIN', 'PRODUCTION', 'QUALITY_CONTROL', 'INSPECTOR'] },
      { key: 'shopReport', href: '/shop-report', icon: ClipboardList, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'SUPPLY'] },
      { key: 'monitoring', href: '/monitoring', icon: BarChart3, roles: ['ADMIN', 'DIRECTOR', 'PRODUCTION', 'QUALITY_CONTROL', 'SUPPLY'] },
    ]
  },
  {
    key: 'navTrade',
    title: "Savdo va Ta'minot",
    items: [
      { key: 'supply', href: '/supply', icon: Package, roles: ['ADMIN', 'DIRECTOR', 'SUPPLY', 'QUALITY_CONTROL', 'ACCOUNTING'] },
      { key: 'orders', href: '/orders', icon: ShoppingCart, roles: ['ADMIN', 'DIRECTOR', 'SUPPLY', 'WAREHOUSE_MANAGER', 'WAREHOUSE'] },
      { key: 'supplierDebts', href: '/supplier-debts', icon: DollarSign, roles: ['ADMIN', 'SUPPLY', 'ACCOUNTING'] },
      { key: 'suppliers', href: '/suppliers', icon: Truck, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'SUPPLY'] },
    ]
  },
  {
    key: 'navFinance',
    title: 'Moliya va HR',
    items: [
      { key: 'accounting', href: '/accounting', icon: DollarSign, roles: ['ADMIN', 'DIRECTOR', 'ACCOUNTING'] },
      { key: 'hr', href: '/hr', icon: Briefcase, roles: ['DIRECTOR', 'HR'] },
      // hidden from the director for now (owner's request 2026-12-09); HR keeps it
      { key: 'staff', href: '/director/staff', icon: Users, roles: ['HR'] },
      { key: 'firstAid', href: '/first-aid', icon: HeartPulse, roles: ['ADMIN', 'HR'] },
      { key: 'medosmotr', href: '/medosmotr', icon: Activity, roles: ['ADMIN', 'DIRECTOR', 'HR', 'QUALITY_CONTROL'] },
      { key: 'driversMedical', href: '/drivers-medical', icon: Truck, roles: ['ADMIN', 'LOGISTICS', 'HR'] },
      { key: 'degustatsiya', href: '/degustatsiya', icon: UtensilsCrossed, roles: ['ADMIN', 'HR'] },
      { key: 'reports', href: '/reports', icon: BarChart3, roles: ['ADMIN', 'DIRECTOR', 'ACCOUNTING'] },
    ]
  },
  {
    key: 'navSystem',
    title: 'Tizim va Boshqaruv',
    items: [
      { key: 'customTables', href: '/custom-tables', icon: Table2, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL'] },
      { key: 'reconciliation', href: '/admin/reconciliation', icon: ShieldAlert, roles: ['ADMIN', 'DIRECTOR'] },
      { key: 'users', href: '/users', icon: Users, roles: ['ADMIN', 'DIRECTOR', 'HR'] },
      { key: 'supervisors', href: '/supervisors', icon: UserCheck, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL'] },
      { key: 'chat', href: '/chat', icon: MessageSquare, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'INSPECTOR', 'SUPPLY', 'WAREHOUSE_MANAGER', 'WAREHOUSE', 'PRODUCTION', 'HR', 'ACCOUNTING', 'ACCOUNTANT', 'KITCHEN', 'DEGUSTATION'] },
      { key: 'security', href: '/security', icon: ShieldAlert, roles: ['ADMIN', 'SECURITY'] },
      { key: 'backup', href: '/backup', icon: Database, roles: ['ADMIN'] },
      { key: 'archive', href: '/archive', icon: Archive, roles: ['ADMIN', 'DIRECTOR'] },
    ]
  }
]

function SidebarInner({ userRole = 'OPERATOR', userName = 'Foydalanuvchi' }: { userRole?: string, userName?: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentTab = searchParams ? searchParams.get('tab') : null
  const { t, formatDual, lang } = useLanguage()
  const { isOpen, close } = useSidebar()
  const unreadCount = useChatBadge((s) => s.unreadCount)

  const translate = t
  const formatText = formatDual

  // Pinned Bottom Settings configuration based on user role (Fixed above User Profile)
  const settingsConfig = useMemo(() => {
    if (userRole === 'WAREHOUSE') {
      return {
        href: '/settings?tab=warehouse',
        label: translate('warehouseSettings'),
      }
    }
    if (userRole === 'QUALITY_CONTROL' || userRole === 'INSPECTOR') {
      return {
        href: '/settings?tab=qc',
        label: translate('qcSettings'),
      }
    }
    if (userRole === 'SUPPLY') {
      return {
        href: '/settings?tab=supply',
        label: translate('supplySettings'),
      }
    }
    if (userRole === 'HR' || userRole === 'DEGUSTATION') {
      return {
        href: '/settings?tab=chairmen',
        label: translate('chairmenSettings'),
      }
    }
    if (userRole === 'ADMIN' || userRole === 'DIRECTOR') {
      return {
        href: '/settings',
        label: translate('settings'),
      }
    }
    return {
      href: '/settings',
      label: translate('settings'),
    }
  }, [userRole, translate])

  const isSettingsActive = useMemo(() => {
    if (!settingsConfig) return false
    if (pathname !== '/settings' && !pathname.startsWith('/settings/')) return false
    if (settingsConfig.href.includes('?tab=')) {
      const targetTab = settingsConfig.href.split('?tab=')[1]
      return !currentTab || currentTab === targetTab
    }
    return true
  }, [pathname, currentTab, settingsConfig])

  // STRICT PRIVACY & ISOLATION: SUPPLIER role only sees their own orders portal
  if (userRole === 'SUPPLIER') {
    return (
      <>
        {/* Mobile Overlay */}
        {isOpen && (
          <div 
            className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-xs transition-opacity duration-200 animate-in fade-in" 
            onClick={close}
          />
        )}

        {/* Sidebar */}
        <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-dark-900 border-r border-dark-700 flex flex-col h-full transform transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          {/* Logo */}
          <div className="px-5 py-6 border-b border-dark-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <Truck size={20} className="text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-white leading-tight">Green Processing</h1>
                <p className="text-xs text-emerald-400 font-semibold leading-tight">
                  {formatText('Yetkazib Beruvchi', 'Кабинет Поставщика', 'Supplier Portal')}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation - Only My Orders */}
          <nav className="flex-1 px-3 py-4 space-y-2 overflow-y-auto custom-scrollbar">
            <h3 className="px-4 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              {formatText('Portal Menyu', 'Меню портала', 'Portal Menu')}
            </h3>
            <Link
              href="/supplier-portal"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/supplier-portal')
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <Truck size={17} />
              <span>{formatText('Buyurtmalarim', 'Мои Заказы', 'My Orders')}</span>
            </Link>
          </nav>

          {/* Bottom info */}
          <div className="px-5 py-4 border-t border-dark-700 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-bold text-emerald-400">P</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300 truncate">{userName}</p>
                <p className="text-[10px] text-emerald-400 font-semibold truncate">
                  {lang === 'ru' ? 'Поставщик' : lang === 'en' ? 'Supplier' : "Ta'minotchi"}
                </p>
              </div>
            </div>
            <button 
              onClick={() => logout()} 
              className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors flex-shrink-0"
              title={translate('logout')}
            >
              <LogOut size={16} />
            </button>
          </div>
        </aside>
      </>
    )
  }

  // STRICT PRIVACY & ISOLATION FOR KITCHEN (Oshpaz - faqat xodimlar oshxonasi va chat)
  if (userRole === 'KITCHEN') {
    return (
      <>
        {isOpen && (
          <div 
            className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm transition-opacity" 
            onClick={close}
          />
        )}

        <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-dark-900 border-r border-dark-700 flex flex-col h-full transform transition-transform duration-300 md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="px-5 py-6 border-b border-dark-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-orange-400 flex items-center justify-center shadow-lg shadow-amber-500/20">
                <Utensils size={20} className="text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-white leading-tight">Green Processing</h1>
                <p className="text-xs text-amber-400 font-semibold leading-tight">
                  {formatText('Oshxona Xodimi', 'Кухня персонала', 'Kitchen Staff')}
                </p>
              </div>
            </div>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-2 overflow-y-auto custom-scrollbar">
            <h3 className="px-4 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              {formatText('Oshxona Menyu', 'Меню кухни', 'Kitchen Menu')}
            </h3>

            <Link
              href="/kitchen"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/kitchen')
                  ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <Utensils size={17} />
              <span>{formatText('Xodimlar oshxonasi', 'Кухня персонала', 'Staff Kitchen')}</span>
            </Link>

            <Link
              href="/chat?group=kitchen_supply"
              onClick={close}
              className={`flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/chat')
                  ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <MessageSquare size={17} />
                <span>{formatText('Oshxona Chati', 'Чат кухни', 'Kitchen Chat')}</span>
              </div>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse">
                  {unreadCount}
                </span>
              )}
            </Link>
          </nav>

          {/* Pinned Bottom Settings Link (Fixed above user profile) */}
          <div className="px-3 py-2 border-t border-dark-700 bg-dark-900/60">
            <Link
              href="/settings"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                pathname === '/settings'
                  ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-dark-800'
              }`}
            >
              <Settings size={17} />
              <span>{formatText('Sozlamalar', 'Настройки', 'Settings')}</span>
            </Link>
          </div>

          <div className="px-5 py-4 border-t border-dark-700 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-bold text-amber-400">O</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300 truncate">{userName}</p>
                <p className="text-[10px] text-amber-400 font-semibold truncate">
                  {lang === 'ru' ? 'Повар' : lang === 'en' ? 'Chef' : 'Oshpaz'}
                </p>
              </div>
            </div>
            <button 
              onClick={() => logout()} 
              className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors flex-shrink-0"
              title={translate('logout')}
            >
              <LogOut size={16} />
            </button>
          </div>
        </aside>
      </>
    )
  }

  // STRICT PRIVACY & ISOLATION FOR DEGUSTATION (Degustatsiya va SanPiN bo'limi)
  if (userRole === 'DEGUSTATION') {
    return (
      <>
        {/* Mobile Overlay */}
        {isOpen && (
          <div 
            className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-xs transition-opacity duration-200 animate-in fade-in" 
            onClick={close}
          />
        )}

        {/* Sidebar */}
        <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-dark-900 border-r border-dark-700 flex flex-col h-full transform transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          {/* Logo */}
          <div className="px-5 py-6 border-b border-dark-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
                <UtensilsCrossed size={20} className="text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-white leading-tight">Green Processing</h1>
                <p className="text-xs text-orange-400 font-semibold leading-tight">
                  {formatText('Degustatsiya', 'Дегустация', 'Degustation')}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-2 overflow-y-auto custom-scrollbar">
            <h3 className="px-4 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              {formatText('SanPiN Jurnallari', 'Журналы СанПиН', 'SanPiN Journals')}
            </h3>

            {/* 1. Oshxona jurnali (Brakeraj) */}
            <Link
              href="/degustatsiya"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname === '/degustatsiya' || pathname.startsWith('/degustatsiya')
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <UtensilsCrossed size={17} />
              <span>{formatText('Oshxona jurnali (Brakeraj)', 'Журнал кухни (Бракераж)', 'Kitchen Journal (Brakerage)')}</span>
            </Link>

            {/* 2. Birinchi tibbiy yordam */}
            <Link
              href="/first-aid"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/first-aid')
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <HeartPulse size={17} />
              <span>{formatText('Birinchi yordam jurnali', 'Журнал первой помощи', 'First Aid Journal')}</span>
            </Link>

            {/* 3. Haydovchilar tibbiy ko'rigi */}
            <Link
              href="/drivers-medical"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/drivers-medical')
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <Truck size={17} />
              <span>{formatText("Haydovchilar ko'rigi", 'Медосмотр водителей', 'Drivers Medical Check')}</span>
            </Link>

            {/* 4. Xodimlar medosmotri (har 6 oyda) */}
            <Link
              href="/medosmotr"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/medosmotr')
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <Activity size={17} />
              <span>{formatText('Medosmotr', 'Медосмотр', 'Medical exams')}</span>
            </Link>

            <h3 className="px-4 text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-4 mb-2">
              {formatText('Aloqa', 'Связь', 'Communication')}
            </h3>

            {/* 4. Oshxona va Ta'minot Chati */}
            <Link
              href="/chat?group=kitchen_supply"
              onClick={close}
              className={`flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                pathname.startsWith('/chat')
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <MessageSquare size={17} />
                <span>{formatText('Oshxona Chati', 'Чат кухни', 'Kitchen Chat')}</span>
              </div>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse">
                  {unreadCount}
                </span>
              )}
            </Link>
          </nav>

          {/* Pinned Bottom Settings (Fixed above user profile) */}
          <div className="px-3 py-2 space-y-1 border-t border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-900">
            <Link
              href="/guide"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                pathname === '/guide'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <BookOpen size={17} />
              <span>{formatText("Qo'llanma", 'Руководство', 'User guide')}</span>
            </Link>
            <Link
              href="/settings?tab=chairmen"
              onClick={close}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                pathname === '/settings'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-dark-800'
              }`}
            >
              <Settings size={17} />
              <span>{formatText('Raislar & Imzolar sozlamalari', 'Настройки председателей', 'Chairmen Settings')}</span>
            </Link>
          </div>

          {/* User profile & logout */}
          <div className="px-5 py-4 border-t border-dark-700 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-orange-500/20 border border-orange-500/30 flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-bold text-orange-400">D</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300 truncate">{userName}</p>
                <p className="text-[10px] text-orange-400 font-semibold truncate">
                  {lang === 'ru' ? 'Дегустация' : lang === 'en' ? 'Degustation' : 'Degustatsiya'}
                </p>
              </div>
            </div>
            <button 
              onClick={() => logout()} 
              className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors flex-shrink-0"
              title={translate('logout')}
            >
              <LogOut size={16} />
            </button>
          </div>
        </aside>
      </>
    )
  }

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-xs transition-opacity duration-200 animate-in fade-in" 
          onClick={close}
        />
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-dark-900 border-r border-slate-200 dark:border-dark-700 flex flex-col h-full transform transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      {/* Logo */}
      <div className="px-5 py-6 border-b border-slate-200 dark:border-dark-700">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl gradient-blue flex items-center justify-center shadow-lg glow-blue shrink-0">
            <FileSpreadsheet size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Green Processing</h1>
            <p className="text-xs text-slate-500 leading-tight">{formatText('ERP Tizimi', 'ERP Система', 'ERP System')}</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto custom-scrollbar">
        {navSections.map((section, idx) => {
          // Filter items based on userRole
          const visibleItems = section.items.filter(item => {
            // Direktor paneli faqat DIRECTOR uchun ko'rinadi
            if (item.key === 'director' && userRole !== 'DIRECTOR') {
              return false
            }
            // Director panel items requested by user + contextual sub-pages when visiting a department
            if (userRole === 'DIRECTOR') {
              // the director's menu is fixed: no department pages are added when visiting one
              const directorAllowedKeys = [
                'director',
                'directorDynamics',
                'planForecastActual',
                'directorCharts',
                'archive',
                // production is in the product window of the director panel (owner's request 2026-12-10)
                'accounting',
                // the conditional-acceptance / rejection acts: in the reports, and the page where the
                // director approves them after the three departments (owner, 2026-12-10)
                'reports',
                'qualityActs',
                'chat',
                'settings',
              ]
              return directorAllowedKeys.includes(item.key)
            }
            return item.roles.includes(userRole) || userRole === 'ADMIN'
          })
          
          if (visibleItems.length === 0) return null

          return (
            <div key={idx} className="space-y-1">
              <h3 className="px-4 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                {translate(section.key, section.title)}
              </h3>
              {visibleItems.map((item) => {
                const Icon = item.icon
                let isActive = false
                if (item.href.includes('?tab=')) {
                  const itemTab = item.href.split('?tab=')[1]
                  const basePath = item.href.split('?')[0]
                  isActive = (pathname === basePath && currentTab === itemTab) || pathname === `${basePath}/${itemTab}`
                } else if (item.href === '/inspections/new') {
                  isActive = pathname === '/inspections/new'
                } else if (item.href === '/inspections') {
                  isActive = pathname === '/inspections' || (pathname.startsWith('/inspections/') && pathname !== '/inspections/new')
                } else if (item.href === '/incoming-acts/disinfection') {
                  isActive = pathname.startsWith('/incoming-acts/disinfection')
                } else if (item.href === '/incoming-acts') {
                  isActive = pathname === '/incoming-acts' || (pathname.startsWith('/incoming-acts/') && !pathname.startsWith('/incoming-acts/disinfection'))
                } else if (item.href === '/production/daily-checklist') {
                  isActive = pathname.startsWith('/production/daily-checklist') || pathname.startsWith('/inspector/daily-checklist')
                } else if (item.href === '/production/journals') {
                  isActive = pathname.startsWith('/production/journals')
                } else if (item.href === '/inspector') {
                  isActive = pathname === '/inspector'
                } else if (item.href === '/warehouse') {
                  isActive = pathname === '/warehouse' && (!currentTab || currentTab === 'inventory')
                } else if (item.href === '/supply') {
                  isActive = pathname === '/supply' || pathname.startsWith('/supply/')
                } else if (item.href === '/orders') {
                  isActive = pathname === '/orders' && currentTab !== 'debts'
                } else if (item.href === '/dashboard' || item.href === '/director') {
                  isActive = pathname === item.href
                } else {
                  isActive = pathname === item.href || pathname.startsWith(item.href + '/')
                }

                const isChat = item.key === 'chat'
                const hasChatBadge = isChat && unreadCount > 0

                if ((item as any).highlight) {
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      className="flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm
                                 bg-blue-600 hover:bg-blue-500 text-white shadow-lg hover:shadow-blue-500/30
                                 transition-all duration-200 my-2"
                    >
                      <Icon size={18} />
                      <span className="flex-1">
                        {item.href === '/supply'
                          ? formatText("Ta'minot (Supply)", 'Снабжение (Supply)', 'Supply')
                          : item.href === '/admin/reconciliation'
                              ? formatText('Data Integrity', 'Целостность данных', 'Data Integrity')
                              : translate(item.key)}
                      </span>
                      {hasChatBadge && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black shadow-md shadow-rose-500/40 animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                          <span>{unreadCount}</span>
                        </span>
                      )}
                    </Link>
                  )
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={close}
                    className={`sidebar-link group flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                      isActive 
                        ? 'active bg-blue-50/90 text-blue-600 font-bold border border-blue-200/80 dark:bg-dark-800 dark:text-white dark:border-transparent shadow-xs' 
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-dark-800/80 dark:hover:text-white font-medium'
                    }`}
                  >
                    <div className="relative">
                      <Icon 
                        size={18} 
                        className={`transition-colors ${
                          isActive 
                            ? 'text-blue-600 dark:text-blue-400' 
                            : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
                        }`} 
                      />
                      {hasChatBadge && (
                        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                        </span>
                      )}
                    </div>
                    <span className="flex-1">
                      {item.href === '/supply'
                        ? formatText("Ta'minot (Supply)", 'Снабжение (Supply)', 'Supply')
                        : item.href === '/admin/reconciliation'
                            ? formatText('Data Integrity', 'Целостность данных', 'Data Integrity')
                            : translate(item.key)}
                    </span>
                    {hasChatBadge && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black shadow-md shadow-rose-500/30 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                        <span>{unreadCount}</span>
                      </span>
                    )}
                    {isActive && <ChevronRight size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />}
                  </Link>
                )
              })}
            </div>
          )
        })}
      </nav>

      {/* Pinned Bottom Settings Link (Fixed above user profile, stays visible during scroll) */}
      {settingsConfig && (
        <div className="px-3 py-2 space-y-1 border-t border-slate-200 dark:border-dark-700 bg-slate-50/70 dark:bg-dark-900/70 backdrop-blur-xs">
          {/* User guide: screenshots of every page and what each button does (sits above Settings) */}
          <Link
            href="/guide"
            onClick={close}
            className={`group flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-all duration-150 ${
              pathname.startsWith('/guide')
                ? 'active bg-blue-50/90 text-blue-600 font-bold border border-blue-200/80 dark:bg-dark-800 dark:text-white dark:border-transparent shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-dark-800/80 dark:hover:text-white font-medium'
            }`}
          >
            <BookOpen
              size={18}
              className={`transition-colors ${
                pathname.startsWith('/guide')
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
              }`}
            />
            <span className="flex-1 font-semibold">{formatDual("Qo'llanma", 'Руководство', 'User guide')}</span>
            {pathname.startsWith('/guide') && <ChevronRight size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />}
          </Link>
          <Link
            href={settingsConfig.href}
            onClick={close}
            className={`group flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-all duration-150 ${
              isSettingsActive 
                ? 'active bg-blue-50/90 text-blue-600 font-bold border border-blue-200/80 dark:bg-dark-800 dark:text-white dark:border-transparent shadow-xs' 
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-dark-800/80 dark:hover:text-white font-medium'
            }`}
          >
            <Settings 
              size={18} 
              className={`transition-colors ${
                isSettingsActive 
                  ? 'text-blue-600 dark:text-blue-400' 
                  : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
              }`} 
            />
            <span className="flex-1 font-semibold">{settingsConfig.label}</span>
            {isSettingsActive && <ChevronRight size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />}
          </Link>
        </div>
      )}

      {/* Bottom info */}
      <div className="px-5 py-4 border-t border-slate-200 dark:border-dark-700 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center shrink-0">
            <span className="text-xs font-bold text-blue-500 dark:text-blue-400">U</span>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-300 truncate">{userName}</p>
            <p className="text-[10px] text-slate-500 truncate">
              {userRole === 'DIRECTOR'
                ? (lang === 'ru' ? 'Директор' : lang === 'en' ? 'Director' : 'Direktor') 
                : userRole === 'DEGUSTATION'
                ? (lang === 'ru' ? 'Дегустация' : lang === 'en' ? 'Degustation' : 'Degustatsiya')
                : userRole}
            </p>
          </div>
        </div>
        <button 
          onClick={() => logout()} 
          className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors"
          title={translate('logout')}
        >
          <LogOut size={16} />
        </button>
      </div>
      </aside>
    </>
  )
}

export default function Sidebar(props: { userRole?: string, userName?: string }) {
  return (
    <Suspense fallback={null}>
      <SidebarInner {...props} />
    </Suspense>
  )
}
