import { AppShell } from '@/components/AppShell'
import { requireRole } from '@/lib/auth'

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole(['student'])
  return (
    <AppShell
      roleLabel="Student"
      name={profile.full_name}
      links={[
        { href: '/student', label: 'My Results' },
        { href: '/student/report', label: 'Term Report' },
      ]}
    >
      {children}
    </AppShell>
  )
}
