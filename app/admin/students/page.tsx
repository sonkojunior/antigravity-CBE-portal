import { requireRole } from '@/lib/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { GRADES } from '@/lib/constants'
import type { Student } from '@/lib/types'
import { createStudent, deleteStudent, resetPassword, updateStudent } from '../actions'

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string; q?: string }>
}) {
  const { supabase } = await requireRole(['admin'])
  const sp = await searchParams

  let query = supabase.from('students').select('*').order('grade').order('full_name').limit(300)
  if (sp.grade) query = query.eq('grade', sp.grade)
  if (sp.q) query = query.or(`full_name.ilike.%${sp.q.replace(/[%,()]/g, '')}%,admission_no.ilike.%${sp.q.replace(/[%,()]/g, '')}%`)
  const { data } = await query
  const students = (data ?? []) as Student[]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Students & Classes</h1>

      <section className="card">
        <h2 className="mb-4 font-semibold">Register student</h2>
        <ActionForm action={createStudent} resetOnSuccess className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className="label">Admission number</label><input name="admission_no" className="input" required /></div>
            <div><label className="label">Full name</label><input name="full_name" className="input" required /></div>
            <div>
              <label className="label">Grade</label>
              <select name="grade" className="input" required defaultValue="">
                <option value="" disabled>Select…</option>
                {GRADES.map((g) => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div><label className="label">Stream (optional)</label><input name="stream" className="input" placeholder="e.g. East" /></div>
            <div><label className="label">Email (optional)</label><input name="email" type="email" className="input" /></div>
            <div><label className="label">Temporary password</label><input name="password" minLength={8} className="input" required /></div>
          </div>
          <SubmitButton>Register student</SubmitButton>
        </ActionForm>
      </section>

      <form method="get" className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Grade</label>
          <select name="grade" defaultValue={sp.grade ?? ''} className="input">
            <option value="">All</option>
            {GRADES.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
        <div><label className="label">Search</label><input name="q" defaultValue={sp.q ?? ''} className="input" placeholder="Name or admission no." /></div>
        <button className="btn" type="submit">Filter</button>
      </form>

      <section className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50">
            <tr><th className="th">Adm. No</th><th className="th">Name</th><th className="th">Grade</th><th className="th">Stream</th><th className="th">Actions</th></tr>
          </thead>
          <tbody className="divide-y">
            {students.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No students found.</td></tr>}
            {students.map((s) => (
              <tr key={s.id} className="align-top">
                <td className="td font-mono">{s.admission_no}</td>
                <td className="td">{s.full_name}</td>
                <td className="td">{s.grade}</td>
                <td className="td">{s.stream ?? '—'}</td>
                <td className="td space-y-2">
                  <ActionForm action={deleteStudent} confirmMessage={`Delete ${s.full_name} and ALL their marks and portfolios?`}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton className="btn btn-sm btn-danger">Delete</SubmitButton>
                  </ActionForm>
                  <details>
                    <summary className="cursor-pointer text-xs font-medium text-emerald-700">Edit / reset password</summary>
                    <div className="mt-2 w-72 space-y-3 rounded border p-3">
                      <ActionForm action={updateStudent} className="space-y-2">
                        <input type="hidden" name="id" value={s.id} />
                        <input name="full_name" defaultValue={s.full_name} className="input" required />
                        <select name="grade" defaultValue={s.grade} className="input">
                          {GRADES.map((g) => <option key={g}>{g}</option>)}
                        </select>
                        <input name="stream" defaultValue={s.stream ?? ''} placeholder="Stream" className="input" />
                        <SubmitButton className="btn btn-sm btn-primary">Save</SubmitButton>
                      </ActionForm>
                      <ActionForm action={resetPassword} className="flex gap-2" resetOnSuccess>
                        <input type="hidden" name="user_id" value={s.user_id ?? ''} />
                        <input name="password" minLength={8} placeholder="New password" className="input" required />
                        <SubmitButton className="btn btn-sm">Reset</SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
