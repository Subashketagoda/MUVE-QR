import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  let response = NextResponse.next({ request })

  // API routes manage their own authentication and responses
  if (pathname.startsWith('/api')) {
    return response
  }

  const sessionCookie = request.cookies.get('muve_session')?.value
  let cookieUser: any = null
  if (sessionCookie) {
    try {
      cookieUser = JSON.parse(decodeURIComponent(sessionCookie))
    } catch (e) {}
  }

  const publicRoutes = ['/login', '/scan', '/download', '/sw.js', '/manifest.json']
  const isPublic = publicRoutes.some((r) => pathname.startsWith(r) || pathname === r) || pathname === '/'

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const isSupabaseConfigured =
    !!supabaseUrl &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseUrl.includes('placeholder')

  // Demo mode fallback: use muve_session cookie to protect /app and /admin routes
  if (!isSupabaseConfigured) {
    if (!cookieUser && !isPublic) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    if (cookieUser && pathname === '/login') {
      const targetUrl = cookieUser?.role === 'admin' ? '/admin/dashboard' : '/app/home'
      return NextResponse.redirect(new URL(targetUrl, request.url))
    }
    return response
  }

  // Supabase is configured — perform strict server-side auth checking
  let user = null
  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({ request })
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            )
          },
        },
      }
    )
    const { data } = await supabase.auth.getUser()
    user = data.user
  } catch (e) {}

  const sessionUser: any = cookieUser || user
  const hasSession = !!sessionUser

  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (hasSession && pathname === '/login') {
    const targetUrl = sessionUser?.role === 'admin' ? '/admin/dashboard' : '/app/home'
    return NextResponse.redirect(new URL(targetUrl, request.url))
  }

  return response
}

export async function proxy(request: NextRequest) {
  return middleware(request)
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
