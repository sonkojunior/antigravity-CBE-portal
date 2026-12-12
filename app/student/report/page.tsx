import { requireRole } from '@/lib/auth'
import { GradeBadge } from '@/components/GradeBadge'
import { PrintButton } from '@/components/PrintButton'
import { ResultsTable, type ResultRow } from '@/components/ResultsTable'
import { TERMS, currentTerm, fmtDate } from '@/lib/constants'
import { LEVELS, LEVEL_ORDER, overallFromTotals } from '@/lib/grading'
import type { Portfolio, Student } from '@/lib/types'

export default async function ReportCardPage({
  searchParams,
}: {
  searchParams: Promise<{ term?: string; year?: string }>
}) {
  const { supabase, user } = await requireRole(['student'])
  const sp = await searchParams
  const term = TERMS.includes(Number(sp.term)) ? Number(sp.term) : currentTerm()
  const year = Number(sp.year) >= 2000 ? Number(sp.year) : new Date().getFullYear()

  const { data: st } = await supabase.from('students').select('*').eq('user_id', user.id).maybeSingle()
  const student = st as Student | null
  if (!student) return <p className="card">Learner record not found.</p>

  const [{ data: res }, { data: pf }] = await Promise.all([
    supabase
      .from('assessments')
      .select('*, subjects(name,code)')
      .eq('student_id', student.id)
      .eq('term', term)
      .eq('year', year)
      .eq('published', true),
    supabase
      .from('project_portfolios')
      .select('*')
      .eq('student_id', student.id)
      .eq('term', term)
      .eq('year', year),
  ])
  const rows = ((res ?? []) as ResultRow[]).sort((a, b) =>
    (a.subjects?.name ?? '').localeCompare(b.subjects?.name ?? '')
  )
  const portfolios = (pf ?? []) as Portfolio[]
  const overall = overallFromTotals(rows.map((r) => r.total))

  return (
    <div className="mx-auto max-w-4xl space-y-6 bg-white print:max-w-none">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex items-end gap-2">
          <select name="term" defaultValue={term} className="input w-28">
            {TERMS.map((t) => <option key={t} value={t}>Term {t}</option>)}
          </select>
          <input name="year" type="number" defaultValue={year} className="input w-24" />
          <button className="btn" type="submit">View</button>
        </form>
        <PrintButton />
      </div>

      <header className="border-b-2 border-emerald-700 pb-4 text-center">
        <h1 className="text-2xl font-bold uppercase tracking-wide">
          {process.env.NEXT_PUBLIC_SCHOOL_NAME || 'CBC School'}
        </h1>
        <p className="font-semibold">Term {term} {year} Assessment Report</p>
      </header>

      <section className="grid gap-2 text-sm sm:grid-cols-2">
        <p><strong>Learner:</strong> {student.full_name}</p>
        <p><strong>Admission No:</strong> {student.admission_no}</p>
        <p><strong>Grade:</strong> {student.grade}{student.stream ? ` ${student.stream}` : ''}</p>
        <p><strong>Date issued:</strong> {fmtDate(new Date().toISOString())}</p>
      </section>

      <ResultsTable rows={rows} />

      {overall.level && (
        <section className="flex flex-wrap items-center gap-6 rounded border p-4">
          <p><strong>Average:</strong> {overall.average?.toFixed(2)}%</p>
          <p className="flex items-center gap-2">
            <strong>Overall level:</strong> <GradeBadge level={overall.level} /> {LEVELS[overall.level].label}
          </p>
        </section>
      )}

      {portfolios.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Project portfolio comments</h2>
          {portfolios.map((p) => (
            <div key={p.id} className="break-inside-avoid rounded border p-3 text-sm">
              <p className="font-semibold">
                {p.title}{p.competency_strand ? ` — ${p.competency_strand}` : ''}{p.score != null ? ` (${Number(p.score)})` : ''}
              </p>
              <p className="mt-1">{p.remarks || 'No remarks.'}</p>
            </div>
          ))}
        </section>
      )}

      <footer className="border-t pt-3 text-xs text-slate-500">
        <p className="font-semibold">CBC performance levels</p>
        <p>
          {LEVEL_ORDER.map((l) => `${l}: ${LEVELS[l].label} (${LEVELS[l].range}, ${LEVELS[l].points} pts)`).join(' · ')}
        </p>
        <div className="mt-8 grid grid-cols-2 gap-8">
          <p className="border-t pt-1">Class teacher’s signature</p>
          <p className="border-t pt-1">Principal’s signature &amp; stamp</p>
        </div>
      </footer>
    </div>
  )
}
