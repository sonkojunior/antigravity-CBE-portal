import { AppShell } from '@/components/AppShell'
import { requireRole } from '@/lib/auth'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole(['admin'])
  return (
    <AppShell
      roleLabel="Administrator"
      name={profile.full_name}
      links={[
        { href: '/admin', label: 'Overview' },
        { href: '/admin/teachers', label: 'Teachers' },
        { href: '/admin/students', label: 'Students' },
        { href: '/admin/subjects', label: 'Subjects & Weights' },
        { href: '/teacher', label: 'Marks Entry' },
      ]}
    >
      {children}
    </AppShell>
  )
}
