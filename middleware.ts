import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const ACCESS: Record<string, string[]> = {
  '/admin': ['admin'],
  '/teacher': ['teacher', 'admin'], // admins may use the marks grid to publish grades
  '/student': ['student'],
}
const HOME: Record<string, string> = { admin: '/admin', teacher: '/teacher', student: '/student' }

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list: { name: string; value: string; options: CookieOptions }[]) {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  // getUser() validates the JWT with Supabase Auth (never trust getSession() in middleware)
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  const guarded = Object.keys(ACCESS).find((p) => path === p || path.startsWith(p + '/'))

  const redirectTo = (to: string) => {
    const res = NextResponse.redirect(new URL(to, request.url))
    response.cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }

  if (!user) return guarded ? redirectTo('/login') : response

  // Role + status are re-read from the DB on every request, so a suspension takes effect immediately.
  const { data: profile } = await supabase
    .from('profiles')
    .select('role,status')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile) return guarded ? redirectTo('/login?error=noprofile') : response

  if (profile.status === 'disabled') {
    return path === '/suspended' ? response : redirectTo('/suspended')
  }

  if (path === '/' || path === '/login' || path === '/suspended') return redirectTo(HOME[profile.role])

  if (guarded && !ACCESS[guarded].includes(profile.role)) return redirectTo(HOME[profile.role])

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
