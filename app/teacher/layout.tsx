import { AppShell } from '@/components/AppShell'
import { requireRole } from '@/lib/auth'

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole(['teacher', 'admin'])
  const isAdmin = profile.role === 'admin'
  return (
    <AppShell
      roleLabel={isAdmin ? 'Administrator' : 'Teacher'}
      name={profile.full_name}
      links={[
        ...(isAdmin ? [{ href: '/admin', label: '← Admin' }] : []),
        { href: '/teacher', label: 'Marks Entry' },
        { href: '/teacher/portfolios', label: 'Project Portfolios' },
      ]}
    >
      {children}
    </AppShell>
  )
}
