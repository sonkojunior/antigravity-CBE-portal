import { requireRole } from '@/lib/auth'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { GRADES, fmtDate } from '@/lib/constants'
import type { Profile, Subject } from '@/lib/types'
import {
  createTeacher,
  deleteTeacher,
  resetPassword,
  setAccountStatus,
  updateAssignments,
} from '../actions'

function AssignmentFields({
  subjects,
  grades = [],
  subjectIds = [],
}: {
  subjects: Subject[]
  grades?: string[]
  subjectIds?: string[]
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <fieldset>
        <legend className="label">Assigned grades</legend>
        <div className="grid grid-cols-3 gap-1 text-sm">
          {GRADES.map((g) => (
            <label key={g} className="flex items-center gap-1">
              <input type="checkbox" name="grades" value={g} defaultChecked={grades.includes(g)} />
              {g.replace('Grade ', 'G')}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Assigned subjects</legend>
        <div className="max-h-40 space-y-1 overflow-auto text-sm">
          {subjects.length === 0 && <p className="text-slate-400">Add subjects first.</p>}
          {subjects.map((s) => (
            <label key={s.id} className="flex items-center gap-2">
              <input type="checkbox" name="subjects" value={s.id} defaultChecked={subjectIds.includes(s.id)} />
              {s.name}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

export default async function TeachersPage() {
  const { supabase } = await requireRole(['admin'])
  const [{ data: t }, { data: s }] = await Promise.all([
    supabase.from('profiles').select('*').eq('role', 'teacher').order('full_name'),
    supabase.from('subjects').select('*').order('name'),
  ])
  const teachers = (t ?? []) as Profile[]
  const subjects = (s ?? []) as Subject[]
  const subjectName = new Map(subjects.map((x) => [x.id, x.name]))

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Teacher Accounts</h1>

      <section className="card">
        <h2 className="mb-4 font-semibold">Create teacher account</h2>
        <ActionForm action={createTeacher} resetOnSuccess className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className="label">Full name</label><input name="full_name" className="input" required /></div>
            <div><label className="label">Email</label><input name="email" type="email" className="input" required /></div>
            <div><label className="label">TSC / Staff ID</label><input name="staff_id" className="input" /></div>
            <div><label className="label">Temporary password</label><input name="password" type="text" minLength={8} className="input" required /></div>
          </div>
          <AssignmentFields subjects={subjects} />
          <SubmitButton>Create teacher</SubmitButton>
        </ActionForm>
      </section>

      <section className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50">
            <tr>
              <th className="th">Teacher</th><th className="th">Staff ID</th><th className="th">Grades</th>
              <th className="th">Subjects</th><th className="th">Status</th><th className="th">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {teachers.length === 0 && (
              <tr><td className="td text-slate-500" colSpan={6}>No teachers yet.</td></tr>
            )}
            {teachers.map((t) => {
              const disabled = t.status === 'disabled'
              return (
                <tr key={t.id} className="align-top">
                  <td className="td">
                    <div className="font-medium">{t.full_name}</div>
                    <div className="text-xs text-slate-500">{t.email}</div>
                    <div className="text-xs text-slate-400">Added {fmtDate(t.created_at)}</div>
                  </td>
                  <td className="td">{t.staff_id ?? '—'}</td>
                  <td className="td">{t.assigned_grades.join(', ') || '—'}</td>
                  <td className="td">{t.assigned_subjects.map((id) => subjectName.get(id)).filter(Boolean).join(', ') || '—'}</td>
                  <td className="td">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${disabled ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {disabled ? 'Disabled' : 'Active'}
                    </span>
                  </td>
                  <td className="td space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <ActionForm action={setAccountStatus}>
                        <input type="hidden" name="id" value={t.id} />
                        <input type="hidden" name="status" value={disabled ? 'active' : 'disabled'} />
                        <SubmitButton className={`btn btn-sm ${disabled ? 'btn-primary' : ''}`}>
                          {disabled ? 'Reactivate' : 'Disable'}
                        </SubmitButton>
                      </ActionForm>
                      <ActionForm
                        action={deleteTeacher}
                        confirmMessage={`Permanently delete ${t.full_name}? Their entered marks will be kept.`}
                      >
                        <input type="hidden" name="id" value={t.id} />
                        <SubmitButton className="btn btn-sm btn-danger">Delete</SubmitButton>
                      </ActionForm>
                    </div>
                    <details>
                      <summary className="cursor-pointer text-xs font-medium text-emerald-700">Edit / reset password</summary>
                      <div className="mt-2 w-80 space-y-3 rounded border p-3">
                        <ActionForm action={updateAssignments} className="space-y-3">
                          <input type="hidden" name="id" value={t.id} />
                          <input name="full_name" defaultValue={t.full_name} className="input" />
                          <input name="staff_id" defaultValue={t.staff_id ?? ''} placeholder="Staff ID" className="input" />
                          <AssignmentFields subjects={subjects} grades={t.assigned_grades} subjectIds={t.assigned_subjects} />
                          <SubmitButton className="btn btn-sm btn-primary">Save</SubmitButton>
                        </ActionForm>
                        <ActionForm action={resetPassword} className="flex gap-2" resetOnSuccess>
                          <input type="hidden" name="user_id" value={t.id} />
                          <input name="password" minLength={8} placeholder="New password" className="input" required />
                          <SubmitButton className="btn btn-sm">Reset</SubmitButton>
                        </ActionForm>
                      </div>
                    </details>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </div>
  )
}
