import { requireRole, getGradingConfig } from '@/lib/auth'
import { GRADES, TERMS, currentTerm } from '@/lib/constants'
import { MarksGrid, type InitialRow } from '@/components/MarksGrid'
import type { Assessment, Student, Subject } from '@/lib/types'

export default async function MarksEntryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const { supabase, profile } = await requireRole(['teacher', 'admin'])
  const sp = await searchParams
  const isAdmin = profile.role === 'admin'

  const config = await getGradingConfig(supabase)
  const { data: subjectRows } = await supabase.from('subjects').select('*').order('name')
  const allSubjects = (subjectRows ?? []) as Subject[]

  const grades = isAdmin ? GRADES : GRADES.filter((g) => profile.assigned_grades.includes(g))
  const grade = sp.grade && grades.includes(sp.grade) ? sp.grade : ''
  const term = TERMS.includes(Number(sp.term)) ? Number(sp.term) : currentTerm()
  const year = Number(sp.year) >= 2000 ? Number(sp.year) : new Date().getFullYear()

  const subjects = allSubjects.filter(
    (s) =>
      (isAdmin || profile.assigned_subjects.includes(s.id)) &&
      (!grade || s.grades.length === 0 || s.grades.includes(grade))
  )
  const subjectId = subjects.find((s) => s.id === sp.subject)?.id ?? ''

  let students: Student[] = []
  const initial: Record<string, InitialRow> = {}
  if (grade && subjectId) {
    const { data: st } = await supabase
      .from('students')
      .select('*')
      .eq('grade', grade)
      .order('full_name')
    students = (st ?? []) as Student[]
    if (students.length) {
      const { data: as } = await supabase
        .from('assessments')
        .select('*')
        .eq('subject_id', subjectId)
        .eq('term', term)
        .eq('year', year)
        .in('student_id', students.map((s) => s.id))
      ;((as ?? []) as Assessment[]).forEach((a) => {
        initial[a.student_id] = {
          cat1: a.cat1 != null ? Number(a.cat1) : null,
          cat2: a.cat2 != null ? Number(a.cat2) : null,
          exam: a.exam != null ? Number(a.exam) : null,
          project: a.project != null ? Number(a.project) : null,
          published: a.published,
          updated_at: a.updated_at,
          entered_by_name: a.entered_by_name,
        }
      })
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Marks Entry</h1>

      {!isAdmin && (grades.length === 0 || subjects.length === 0) && (
        <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No grades or subjects are assigned to your account yet. Ask the Admin Office to assign them.
        </p>
      )}

      <form method="get" className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Grade</label>
          <select name="grade" defaultValue={grade} className="input" required>
            <option value="" disabled>Select…</option>
            {grades.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Subject / Learning area</label>
          <select name="subject" defaultValue={subjectId} className="input" required>
            <option value="" disabled>Select…</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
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
        <button type="submit" className="btn btn-primary">Load class</button>
      </form>

      {grade && subjectId ? (
        students.length ? (
          <MarksGrid
            key={`${grade}-${subjectId}-${term}-${year}`}
            students={students.map((s) => ({ id: s.id, admission_no: s.admission_no, full_name: s.full_name }))}
            initial={initial}
            config={config}
            subjectId={subjectId}
            term={term}
            year={year}
          />
        ) : (
          <p className="text-slate-500">No students registered in {grade}.</p>
        )
      ) : (
        <p className="text-slate-500">Choose a grade and subject to load the class marks sheet.</p>
      )}
    </div>
  )
}
