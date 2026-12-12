import { requireRole } from '@/lib/auth'
import { GradeBadge } from '@/components/GradeBadge'
import { LEVELS, LEVEL_ORDER } from '@/lib/grading'

export default async function AdminOverview() {
  const { supabase } = await requireRole(['admin'])

  const head = { count: 'exact', head: true } as const
  const [students, activeT, disabledT, ...levelCounts] = await Promise.all([
    supabase.from('students').select('*', head),
    supabase.from('profiles').select('*', head).eq('role', 'teacher').eq('status', 'active'),
    supabase.from('profiles').select('*', head).eq('role', 'teacher').eq('status', 'disabled'),
    ...LEVEL_ORDER.map((l) => supabase.from('assessments').select('*', head).eq('level', l)),
  ])

  const counts = LEVEL_ORDER.map((l, i) => ({ level: l, n: levelCounts[i].count ?? 0 }))
  const totalGraded = counts.reduce((a, c) => a + c.n, 0)

  const stats = [
    { label: 'Total students', value: students.count ?? 0 },
    { label: 'Active teachers', value: activeT.count ?? 0 },
    { label: 'Disabled teachers', value: disabledT.count ?? 0 },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">System Overview</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-1 text-3xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="card">
        <h2 className="mb-1 font-semibold">CBC performance distribution</h2>
        <p className="mb-4 text-sm text-slate-500">All graded subject entries ({totalGraded} total)</p>
        <div className="space-y-3">
          {counts.map(({ level, n }) => (
            <div key={level} className="flex items-center gap-3">
              <div className="w-10"><GradeBadge level={level} /></div>
              <div className="h-5 flex-1 overflow-hidden rounded bg-slate-100">
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${totalGraded ? (n / totalGraded) * 100 : 0}%` }}
                />
              </div>
              <div className="w-40 text-right text-sm">
                <strong>{n}</strong> <span className="text-slate-500">· {LEVELS[level].label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
