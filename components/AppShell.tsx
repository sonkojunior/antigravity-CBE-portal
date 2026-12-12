import Link from 'next/link'
import { GraduationCap, LogOut } from 'lucide-react'
import { signOut } from '@/app/login/actions'

export function AppShell({
  roleLabel,
  name,
  links,
  children,
}: {
  roleLabel: string
  name: string
  links: { href: string; label: string }[]
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen">
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold text-emerald-800">
            <GraduationCap className="h-6 w-6" />
            <span>{process.env.NEXT_PUBLIC_SCHOOL_NAME || 'CBC School Portal'}</span>
            <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
              {roleLabel}
            </span>
          </div>
          <nav className="flex flex-1 flex-wrap gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span className="hidden sm:inline">{name}</span>
            <form action={signOut}>
              <button className="btn btn-sm" type="submit">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  )
}
