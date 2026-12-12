import Link from 'next/link'
import { ExternalLink, Paperclip } from 'lucide-react'
import { requireRole, signEvidence } from '@/lib/auth'
import { GradeBadge } from '@/components/GradeBadge'
import { ResultsTable, type ResultRow } from '@/components/ResultsTable'
import { TERMS, currentTerm } from '@/lib/constants'
import { LEVELS, LEVEL_ORDER, overallFromTotals } from '@/lib/grading'
import type { Portfolio, Student } from '@/lib/types'

export default async function StudentHome({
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
  if (!student) {
    return <p className="card">Your learner record has not been set up yet. Contact the Admin Office.</p>
  }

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
      .eq('year', year)
      .order('created_at', { ascending: false }),
  ])
  const rows = ((res ?? []) as ResultRow[]).sort((a, b) =>
    (a.subjects?.name ?? '').localeCompare(b.subjects?.name ?? '')
  )
  const portfolios = (pf ?? []) as Portfolio[]
  const urls = await signEvidence(supabase, portfolios.map((p) => p.evidence_path))
  const overall = overallFromTotals(rows.map((r) => r.total))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{student.full_name}</h1>
          <p className="text-slate-500">
            {student.grade}{student.stream ? ` ${student.stream}` : ''} · Adm. No {student.admission_no}
          </p>
        </div>
        <form method="get" className="flex items-end gap-2">
          <div>
            <label className="label">Term</label>
            <select name="term" defaultValue={term} className="input">
              {TERMS.map((t) => <option key={t} value={t}>Term {t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Year</label>
            <input name="year" type="number" defaultValue={year} className="input w-24" />
          </div>
          <button className="btn" type="submit">View</button>
          <Link className="btn btn-primary" href={`/student/report?term=${term}&year=${year}`}>Report card</Link>
        </form>
      </div>

      {overall.level && (
        <div className="card flex flex-wrap items-center gap-6">
          <div>
            <p className="text-sm text-slate-500">Term average</p>
            <p className="text-3xl font-bold">{overall.average?.toFixed(2)}%</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">Overall level</p>
            <div className="mt-1 flex items-center gap-2">
              <GradeBadge level={overall.level} />
              <span className="text-sm">{LEVELS[overall.level].label}</span>
            </div>
          </div>
        </div>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Term {term} {year} results</h2>
        <ResultsTable rows={rows} />
        <p className="text-xs text-slate-500">
          {LEVEL_ORDER.map((l) => `${l} = ${LEVELS[l].label} (${LEVELS[l].range}, ${LEVELS[l].points} pts)`).join('  ·  ')}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Project portfolio feedback</h2>
        {portfolios.length === 0 && <p className="text-slate-500">No portfolio projects recorded for this term.</p>}
        {portfolios.map((p) => (
          <article key={p.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{p.title}</h3>
                {p.competency_strand && <p className="text-sm text-emerald-700">{p.competency_strand}</p>}
              </div>
              {p.score != null && <span className="text-xl font-bold">{Number(p.score)}</span>}
            </div>
            {p.remarks ? (
              <p className="mt-2 rounded bg-slate-50 p-3 text-sm"><strong>Teacher:</strong> {p.remarks}</p>
            ) : (
              <p className="mt-2 text-sm text-slate-400">No remarks yet.</p>
            )}
            <div className="mt-2 flex flex-wrap gap-3 text-sm">
              {p.evidence_url && (
                <a className="inline-flex items-center gap-1 text-emerald-700 underline" href={p.evidence_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" /> Evidence link
                </a>
              )}
              {p.evidence_path && urls[p.evidence_path] && (
                <a className="inline-flex items-center gap-1 text-emerald-700 underline" href={urls[p.evidence_path]} target="_blank" rel="noopener noreferrer">
                  <Paperclip className="h-4 w-4" /> Evidence file
                </a>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}
