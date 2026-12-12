import { requireRole, getGradingConfig } from '@/lib/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { GRADES } from '@/lib/constants'
import type { Subject } from '@/lib/types'
import { createSubject, deleteSubject, updateGradingConfig } from '../actions'

export default async function SubjectsPage() {
  const { supabase } = await requireRole(['admin'])
  const [{ data }, cfg] = await Promise.all([
    supabase.from('subjects').select('*').order('name'),
    getGradingConfig(supabase),
  ])
  const subjects = (data ?? []) as Subject[]

  const rows = [
    { key: 'cat1', label: 'CAT 1', w: cfg.cat1_weight, m: cfg.cat1_max },
    { key: 'cat2', label: 'CAT 2', w: cfg.cat2_weight, m: cfg.cat2_max },
    { key: 'exam', label: 'Main Exam', w: cfg.exam_weight, m: cfg.exam_max },
    { key: 'project', label: 'Project Portfolio', w: cfg.project_weight, m: cfg.project_max },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Subjects & Assessment Weights</h1>

      <section className="card">
        <h2 className="mb-1 font-semibold">Assessment weights</h2>
        <p className="mb-4 text-sm text-slate-500">
          Weights must total 100%. “Max mark” is the paper total each raw score is out of. Saving re-grades every stored assessment.
        </p>
        <ActionForm action={updateGradingConfig} className="space-y-4">
          <div className="grid max-w-xl grid-cols-3 gap-3 text-sm">
            <div className="label">Component</div><div className="label">Weight %</div><div className="label">Max mark</div>
            {rows.map((r) => (
              <div key={r.key} className="contents">
                <div className="self-center font-medium">{r.label}</div>
                <input name={`${r.key}_weight`} type="number" step="0.01" min="0" max="100" defaultValue={r.w} className="input" required />
                <input name={`${r.key}_max`} type="number" step="0.01" min="1" defaultValue={r.m} className="input" required />
              </div>
            ))}
          </div>
          <SubmitButton>Save & re-grade</SubmitButton>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="mb-4 font-semibold">Add subject / learning area</h2>
        <ActionForm action={createSubject} resetOnSuccess className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Name</label><input name="name" className="input" required placeholder="Integrated Science" /></div>
            <div><label className="label">Code</label><input name="code" className="input" required placeholder="INTSCI" /></div>
          </div>
          <fieldset>
            <legend className="label">Offered in grades (leave empty for all)</legend>
            <div className="flex flex-wrap gap-3 text-sm">
              {GRADES.map((g) => (
                <label key={g} className="flex items-center gap-1"><input type="checkbox" name="grades" value={g} />{g}</label>
              ))}
            </div>
          </fieldset>
          <SubmitButton>Add subject</SubmitButton>
        </ActionForm>
      </section>

      <section className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50"><tr><th className="th">Code</th><th className="th">Name</th><th className="th">Grades</th><th className="th"></th></tr></thead>
          <tbody className="divide-y">
            {subjects.length === 0 && <tr><td className="td text-slate-500" colSpan={4}>No subjects yet.</td></tr>}
            {subjects.map((s) => (
              <tr key={s.id}>
                <td className="td font-mono">{s.code}</td>
                <td className="td">{s.name}</td>
                <td className="td">{s.grades.length ? s.grades.join(', ') : 'All grades'}</td>
                <td className="td">
                  <ActionForm action={deleteSubject} confirmMessage={`Delete ${s.name}?`}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton className="btn btn-sm btn-danger">Delete</SubmitButton>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
