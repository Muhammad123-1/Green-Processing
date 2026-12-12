/** The menu and the names of the pages: the sidebar draws this list, the top bar takes its title from it. */
import {
  Activity,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Briefcase,
  CalendarCheck,
  ChefHat,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileSignature,
  FileSpreadsheet,
  FlaskConical,
  HeartPulse,
  HelpCircle,
  History,
  LayoutDashboard,
  MessageSquare,
  Package,
  ShieldAlert,
  ShoppingCart,
  Table2,
  Target,
  Truck,
  UserCheck,
  Users,
  Utensils,
  UtensilsCrossed,
  Warehouse,
} from 'lucide-react'

type Translate = (key: any) => string
type Dual = (uz: string, ru: string, en: string) => string

export const navSections = [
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
      { key: 'qualityActs', href: '/quality-acts', icon: FileSignature, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'WAREHOUSE_MANAGER', 'WAREHOUSE', 'PRODUCTION'] },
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
      { key: 'gp', href: '/finished-goods', icon: Boxes, roles: ['ADMIN', 'WAREHOUSE'] },
      { key: 'warehouse', href: '/warehouse', icon: Warehouse, roles: ['ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE'] },
      // the Zavsklad's page: Supply, management and accounting follow everything on the Supply page
      { key: 'receiving', href: '/receiving', icon: ClipboardList, roles: ['ADMIN', 'WAREHOUSE_MANAGER'] },
      { key: 'products', href: '/products', icon: Package, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'SUPPLY', 'WAREHOUSE_MANAGER', 'WAREHOUSE'] },
      // Supply has no production section: its receipts-and-issues report stands with the warehouse pages
      { key: 'shopReport', href: '/shop-report', icon: ClipboardList, roles: ['SUPPLY'] },
      { key: 'kitchen', href: '/kitchen', icon: Utensils, roles: ['ADMIN', 'KITCHEN', 'HR'] },
    ]
  },
  {
    key: 'navProduction',
    title: 'Ishlab chiqarish',
    items: [
      { key: 'dailyPlan', href: '/daily-plan', icon: CalendarCheck, roles: ['ADMIN', 'PRODUCTION', 'WAREHOUSE', 'TECHNOLOGY'] },
      { key: 'production', href: '/production', icon: ChefHat, roles: ['ADMIN', 'DIRECTOR', 'PRODUCTION'] },
      { key: 'productionJournals', href: '/production/journals', icon: ClipboardCheck, roles: ['ADMIN', 'PRODUCTION', 'QUALITY_CONTROL', 'INSPECTOR'] },
      // daily checklist (/production/daily-checklist) hidden from the menu for now (owner's request 2026-12-10)
      { key: 'shopReport', href: '/shop-report', icon: ClipboardList, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL'] },
      // one «Ishlab chiqarish» per menu: who has /production (its desk and history) does not get /monitoring too
      { key: 'monitoring', href: '/monitoring', icon: BarChart3, roles: ['QUALITY_CONTROL'] },
    ]
  },
  {
    key: 'navTrade',
    title: "Savdo va Ta'minot",
    items: [
      { key: 'supply', href: '/supply', icon: Package, roles: ['ADMIN', 'DIRECTOR', 'SUPPLY', 'QUALITY_CONTROL', 'ACCOUNTING'] },
      { key: 'orders', href: '/orders', icon: ShoppingCart, roles: ['ADMIN', 'DIRECTOR', 'SUPPLY', 'WAREHOUSE_MANAGER', 'WAREHOUSE'] },
      // supplier debts (/supplier-debts) is off the menu for every role, like accounting (owner, 2026-12-12)
      { key: 'suppliers', href: '/suppliers', icon: Truck, roles: ['ADMIN', 'DIRECTOR', 'QUALITY_CONTROL', 'SUPPLY'] },
    ]
  },
  {
    key: 'navFinance',
    title: 'Moliya va HR',
    items: [
      // accounting (/accounting) is off the menu for every role: 1C is not connected (owner, 2026-12-11)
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

/** The menu in the order the role reads it: the warehouse starts with its own section (Kirim, Chiqim, GP ...). */
export const sectionsFor = (role: string) =>
  role === 'WAREHOUSE' || role === 'WAREHOUSE_MANAGER'
    ? [...navSections].sort((a, b) => Number(b.key === 'navWarehouse') - Number(a.key === 'navWarehouse'))
    : navSections

/** the name of a menu item, the same in the sidebar and in the top bar */
export const navTitle = (item: { key: string; href: string }, t: Translate, L: Dual): string =>
  item.href === '/supply'
    ? L("Ta'minot (Supply)", 'Снабжение (Supply)', 'Supply')
    : item.href === '/admin/reconciliation'
      ? L('Data Integrity', 'Целостность данных', 'Data Integrity')
      : t(item.key)

/** The open page's name: the longest menu address it lies under («/orders/15» is still «Buyurtmalar»). */
export function pageTitle(pathname: string, tab: string | null, role: string, t: Translate, L: Dual): string {
  const settings: Record<string, string> = {
    warehouse: t('warehouseSettings'),
    supply: t('supplySettings'),
    qc: t('qcSettings'),
    chairmen: t('chairmenSettings'),
  }
  const names: Record<string, string> = {
    ...Object.fromEntries(navSections.flatMap((s) => s.items).map((i) => [i.href, navTitle(i, t, L)])),
    // pages that are not in the menu
    '/accounting': t('accounting'),
    '/supplier-debts': t('supplierDebts'),
    '/director/dynamics': t('directorDynamics'),
    '/guide': L("Qo'llanma", 'Руководство', 'User guide'),
    '/inspector/daily-checklist': t('dailyChecklist'),
    '/production/daily-checklist': t('dailyChecklist'),
    '/settings': (tab && settings[tab]) || t('settings'),
    ...Object.fromEntries(Object.entries(settings).map(([k, v]) => [`/settings/${k}`, v])),
    '/supplier-portal': L('Buyurtmalarim', 'Мои Заказы', 'My Orders'),
    '/technology': L('Texnologiya', 'Технология', 'Technology'),
    // the kitchen and the degustation have menus of their own, with their own names
    ...(role === 'KITCHEN' && { '/kitchen': L('Xodimlar oshxonasi', 'Кухня персонала', 'Staff Kitchen') }),
    ...(role === 'DEGUSTATION' && {
      '/first-aid': L('Birinchi yordam jurnali', 'Журнал первой помощи', 'First Aid Journal'),
      '/drivers-medical': L("Haydovchilar ko'rigi", 'Медосмотр водителей', 'Drivers Medical Check'),
      '/medosmotr': L('Medosmotr', 'Медосмотр', 'Medical exams'),
    }),
    ...(['KITCHEN', 'DEGUSTATION'].includes(role) && { '/chat': L('Oshxona Chati', 'Чат кухни', 'Kitchen Chat') }),
  }
  const at = Object.keys(names)
    .filter((href) => pathname === href || pathname.startsWith(href + '/'))
    .sort((a, b) => b.length - a.length)[0]
  return at ? names[at] : 'Green Processing ERP'
}
