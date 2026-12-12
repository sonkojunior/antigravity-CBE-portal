import { ExternalLink, Paperclip } from 'lucide-react'
import { requireRole, getGradingConfig, signEvidence } from '@/lib/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { COMPETENCIES, GRADES, TERMS, currentTerm, fmtDate } from '@/lib/constants'
import type { Portfolio, Student, Subject } from '@/lib/types'
import { createPortfolio, deletePortfolio } from '../actions'

export default async function PortfoliosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const { supabase, profile } = await requireRole(['teacher', 'admin'])
  const sp = await searchParams
  const isAdmin = profile.role === 'admin'
  const config = await getGradingConfig(supabase)

  const grades = isAdmin ? GRADES : GRADES.filter((g) => profile.assigned_grades.includes(g))
  const grade = sp.grade && grades.includes(sp.grade) ? sp.grade : ''
  const year = Number(sp.year) >= 2000 ? Number(sp.year) : new Date().getFullYear()

  const { data: sj } = await supabase.from('subjects').select('*').order('name')
  const subjects = ((sj ?? []) as Subject[]).filter(
    (s) =>
      (isAdmin || profile.assigned_subjects.includes(s.id)) &&
      (!grade || s.grades.length === 0 || s.grades.includes(grade))
  )

  let students: Student[] = []
  let portfolios: Portfolio[] = []
  let urls: Record<string, string> = {}
  if (grade) {
    const { data: st } = await supabase.from('students').select('*').eq('grade', grade).order('full_name')
    students = (st ?? []) as Student[]
    if (students.length) {
      const { data: pf } = await supabase
        .from('project_portfolios')
        .select('*')
        .eq('year', year)
        .in('student_id', students.map((s) => s.id))
        .order('created_at', { ascending: false })
        .limit(200)
      portfolios = (pf ?? []) as Portfolio[]
      urls = await signEvidence(supabase, portfolios.map((p) => p.evidence_path))
    }
  }
  const studentName = new Map(students.map((s) => [s.id, s]))
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]))

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Student Project Portfolios</h1>

      <form method="get" className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Grade</label>
          <select name="grade" defaultValue={grade} className="input" required>
            <option value="" disabled>Select…</option>
            {grades.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Year</label>
          <input name="year" type="number" defaultValue={year} className="input w-24" />
        </div>
        <button className="btn btn-primary" type="submit">Load class</button>
      </form>

      {grade && (
        <section className="card">
          <h2 className="mb-4 font-semibold">Record a project</h2>
          <ActionForm action={createPortfolio} resetOnSuccess className="space-y-4">
            <input type="hidden" name="year" value={year} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="label">Student</label>
                <select name="student_id" className="input" required defaultValue="">
                  <option value="" disabled>Select…</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.admission_no})</option>)}
                </select>
              </div>
              <div>
                <label className="label">Subject</label>
                <select name="subject_id" className="input" required defaultValue="">
                  <option value="" disabled>Select…</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Term</label>
                <select name="term" className="input" defaultValue={currentTerm()}>
                  {TERMS.map((t) => <option key={t} value={t}>Term {t}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Score (max {config.project_max})</label>
                <input name="score" type="number" step="0.01" min="0" max={config.project_max} className="input" />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Project title</label>
                <input name="title" className="input" required />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Competency strand</label>
                <input name="competency_strand" list="competencies" className="input" />
                <datalist id="competencies">{COMPETENCIES.map((c) => <option key={c} value={c} />)}</datalist>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Teacher remarks (visible to the learner)</label>
                <textarea name="remarks" rows={3} className="input" />
              </div>
              <div className="sm:col-span-2 space-y-3">
                <div>
                  <label className="label">Evidence link (optional)</label>
                  <input name="evidence_url" type="url" placeholder="https://…" className="input" />
                </div>
                <div>
                  <label className="label">Evidence file (optional, max 4 MB)</label>
                  <input name="evidence_file" type="file" accept="image/*,.pdf,.doc,.docx" className="input" />
                </div>
              </div>
            </div>
            <SubmitButton>Save portfolio entry</SubmitButton>
          </ActionForm>
        </section>
      )}

      {grade && (
        <section className="space-y-3">
          <h2 className="font-semibold">Recorded projects ({portfolios.length})</h2>
          {portfolios.length === 0 && <p className="text-slate-500">Nothing recorded for {grade} in {year} yet.</p>}
          {portfolios.map((p) => (
            <article key={p.id} className="card flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{p.title}</h3>
                <p className="text-sm text-slate-500">
                  {studentName.get(p.student_id)?.full_name} · {p.subject_id ? subjectName.get(p.subject_id) : '—'} · Term {p.term} {p.year}
                  {p.competency_strand ? ` · ${p.competency_strand}` : ''}
                </p>
                {p.remarks && <p className="mt-2 text-sm">{p.remarks}</p>}
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  {p.evidence_url && (
                    <a className="inline-flex items-center gap-1 text-emerald-700 underline" href={p.evidence_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" /> Link
                    </a>
                  )}
                  {p.evidence_path && urls[p.evidence_path] && (
                    <a className="inline-flex items-center gap-1 text-emerald-700 underline" href={urls[p.evidence_path]} target="_blank" rel="noopener noreferrer">
                      <Paperclip className="h-4 w-4" /> Uploaded file
                    </a>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">Recorded {fmtDate(p.created_at)}{p.created_by_name ? ` by ${p.created_by_name}` : ''}</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">{p.score ?? '—'}</div>
                <div className="mb-2 text-xs text-slate-500">/ {config.project_max}</div>
                <ActionForm action={deletePortfolio} confirmMessage="Delete this portfolio entry?">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="path" value={p.evidence_path ?? ''} />
                  <SubmitButton className="btn btn-sm btn-danger">Delete</SubmitButton>
                </ActionForm>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
