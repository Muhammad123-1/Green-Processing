import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/sessionToken'

// Routes that don't require authentication
const publicRoutes = ['/', '/login']
const publicPrefixes = ['/feedback', '/survey']

function getRedirectPathForRole(role?: string) {
  switch (role) {
    case 'DIRECTOR': return '/director';
    case 'QUALITY_CONTROL': return '/dashboard';
    case 'INSPECTOR': return '/inspector';
    case 'TECHNOLOGY': return '/technology';
    case 'PRODUCTION': return '/production';
    case 'KITCHEN': return '/kitchen';
    case 'DEGUSTATION': return '/degustatsiya';
    case 'LOGISTICS': return '/drivers-medical';
    case 'WAREHOUSE_MANAGER': return '/receiving';
    case 'WAREHOUSE': return '/warehouse';
    case 'ACCOUNTING': return '/accounting';
    case 'SUPPLY': return '/supply';
    case 'HR': return '/hr';
    case 'SECURITY': return '/security';
    case 'ADMIN': return '/dashboard';
    case 'SUPPLIER': return '/supplier-portal';
    default: return '/dashboard';
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  
  // Check if it's an API route or static asset, we typically don't block static assets
  if (pathname.startsWith('/_next') || pathname.startsWith('/api') || pathname === '/favicon.ico') {
    return NextResponse.next()
  }

  // Get the session cookie and verify its HMAC signature + expiry (a forged/legacy cookie is not a session)
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)
  const session = await verifySessionToken(sessionCookie?.value)
  const isAuthenticated = !!session

  // If user is not authenticated and trying to access a protected route
  const isPublicPrefix = publicPrefixes.some(prefix => pathname.startsWith(prefix))
  if (!isAuthenticated && !publicRoutes.includes(pathname) && !isPublicPrefix) {
    const loginUrl = new URL('/login', request.url)
    const redirectRes = NextResponse.redirect(loginUrl)
    // Drop an invalid (forged, expired or legacy unsigned) cookie so the user can log in cleanly
    if (sessionCookie) redirectRes.cookies.delete(SESSION_COOKIE_NAME)
    return redirectRes
  }

  // If user is authenticated
  if (isAuthenticated) {
    const userRole = session.role || ''

    // Trying to access login or home page, redirect to their home
    if (pathname === '/login' || pathname === '/') {
      const targetPath = getRedirectPathForRole(userRole)
      return NextResponse.redirect(new URL(targetPath, request.url))
    }

    // STRICT PRIVACY & ISOLATION FOR SUPPLIER ROLE:
    // Supplier can ONLY access /supplier-portal, nothing else in the enterprise ERP!
    if (userRole === 'SUPPLIER') {
      if (!pathname.startsWith('/supplier-portal')) {
        return NextResponse.redirect(new URL('/supplier-portal', request.url))
      }
    }

    // STRICT PRIVACY & ISOLATION FOR DEGUSTATION ROLE:
    // Degustation/SanPiN department accesses Oshxona brakeraj, First Aid, Drivers Medical, chat, and settings
    if (userRole === 'DEGUSTATION') {
      const allowedDegustationPrefixes = ['/degustatsiya', '/first-aid', '/drivers-medical', '/medosmotr', '/chat', '/settings', '/guide']
      const isAllowed = allowedDegustationPrefixes.some(prefix => pathname.startsWith(prefix))
      if (!isAllowed) {
        return NextResponse.redirect(new URL('/degustatsiya', request.url))
      }
    }

    // STRICT PRIVACY & ISOLATION FOR KITCHEN (OSHPAZ) ROLE:
    // Oshpaz faqat /kitchen, /chat va /settings sahifalariga kiradi, ombor yoki kirim-chiqimga kira olmaydi!
    if (userRole === 'KITCHEN') {
      const allowedKitchenPrefixes = ['/kitchen', '/chat', '/settings', '/guide']
      const isAllowed = allowedKitchenPrefixes.some(prefix => pathname.startsWith(prefix))
      if (!isAllowed) {
        return NextResponse.redirect(new URL('/kitchen', request.url))
      }
    }
  }

  return NextResponse.next()
}

// Apply middleware to all routes except api, _next/static, _next/image, favicon.ico
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
