'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { syntheticEmail } from '@/lib/constants'
import type { ActionState } from '@/lib/types'

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const BAN = '876000h' // ~100 years; 'none' lifts it

/* ------------------------------ TEACHERS ------------------------------ */

export async function createTeacher(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const full_name = s(fd, 'full_name')
  const email = s(fd, 'email').toLowerCase()
  const staff_id = s(fd, 'staff_id') || null
  const password = String(fd.get('password') ?? '')
  const grades = fd.getAll('grades').map(String)
  const subjects = fd.getAll('subjects').map(String)

  if (!full_name || !email) return { error: 'Name and email are required.' }
  if (password.length < 8) return { error: 'Temporary password must be at least 8 characters.' }

  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  })
  if (error || !data.user) return { error: error?.message ?? 'Could not create user.' }

  const { error: pe } = await admin.from('profiles').insert({
    id: data.user.id,
    role: 'teacher',
    full_name,
    email,
    staff_id,
    assigned_grades: grades,
    assigned_subjects: subjects,
  })
  if (pe) {
    await admin.auth.admin.deleteUser(data.user.id) // roll back the orphaned auth user
    return { error: pe.message }
  }
  revalidatePath('/admin/teachers')
  return { ok: `Teacher account created for ${email}. Share the temporary password securely.` }
}

export async function setAccountStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireRole(['admin'])
  const id = s(fd, 'id')
  const status = s(fd, 'status')
  if (!['active', 'disabled'].includes(status)) return { error: 'Invalid status.' }
  if (id === user.id) return { error: 'You cannot change your own account status.' }

  const admin = createAdminClient()
  const { data: target } = await admin.from('profiles').select('role').eq('id', id).maybeSingle()
  if (!target || target.role === 'admin') return { error: 'Account not found or not manageable.' }

  const { error } = await admin.from('profiles').update({ status }).eq('id', id)
  if (error) return { error: error.message }
  // Ban/unban in Auth so refresh tokens stop working immediately (RLS already blocks writes)
  const { error: be } = await admin.auth.admin.updateUserById(id, {
    ban_duration: status === 'disabled' ? BAN : 'none',
  })
  if (be) return { error: be.message }

  revalidatePath('/admin', 'layout')
  return { ok: status === 'disabled' ? 'Account suspended.' : 'Account reactivated.' }
}

export async function updateAssignments(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const id = s(fd, 'id')
  const admin = createAdminClient()
  const { error } = await admin
    .from('profiles')
    .update({
      full_name: s(fd, 'full_name') || undefined,
      staff_id: s(fd, 'staff_id') || null,
      assigned_grades: fd.getAll('grades').map(String),
      assigned_subjects: fd.getAll('subjects').map(String),
    })
    .eq('id', id)
    .eq('role', 'teacher')
  if (error) return { error: error.message }
  revalidatePath('/admin/teachers')
  return { ok: 'Teacher updated.' }
}

/** Permanently deletes the login. Marks stay: assessments.entered_by is set NULL and entered_by_name is kept. */
export async function deleteTeacher(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const id = s(fd, 'id')
  const admin = createAdminClient()
  const { data: target } = await admin.from('profiles').select('role').eq('id', id).maybeSingle()
  if (!target || target.role !== 'teacher') return { error: 'Teacher not found.' }
  const { error } = await admin.auth.admin.deleteUser(id)
  if (error) return { error: error.message }
  revalidatePath('/admin/teachers')
  return { ok: 'Teacher deleted. Their historical marks were preserved.' }
}

/* ------------------------------ STUDENTS ------------------------------ */

export async function createStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const admission_no = s(fd, 'admission_no').toUpperCase()
  const full_name = s(fd, 'full_name')
  const grade = s(fd, 'grade')
  const stream = s(fd, 'stream') || null
  const realEmail = s(fd, 'email').toLowerCase()
  const password = String(fd.get('password') ?? '')

  if (!admission_no || !full_name || !grade) return { error: 'Admission number, name and grade are required.' }
  if (password.length < 8) return { error: 'Temporary password must be at least 8 characters.' }

  const email = realEmail || syntheticEmail(admission_no)
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  })
  if (error || !data.user) return { error: error?.message ?? 'Could not create student login.' }
  const uid = data.user.id

  const { error: pe } = await admin
    .from('profiles')
    .insert({ id: uid, role: 'student', full_name, email, admission_no })
  if (pe) {
    await admin.auth.admin.deleteUser(uid)
    return { error: pe.message }
  }
  const { error: se } = await admin
    .from('students')
    .insert({ user_id: uid, admission_no, full_name, grade, stream })
  if (se) {
    await admin.auth.admin.deleteUser(uid) // cascades to profile
    return { error: se.message }
  }
  revalidatePath('/admin/students')
  return { ok: `${full_name} registered. They can sign in with ${admission_no}${realEmail ? ' or their email' : ''}.` }
}

export async function updateStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const id = s(fd, 'id')
  const full_name = s(fd, 'full_name')
  const grade = s(fd, 'grade')
  if (!full_name || !grade) return { error: 'Name and grade are required.' }
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('students')
    .update({ full_name, grade, stream: s(fd, 'stream') || null })
    .eq('id', id)
    .select('user_id')
    .maybeSingle()
  if (error) return { error: error.message }
  if (data?.user_id) await admin.from('profiles').update({ full_name }).eq('id', data.user_id)
  revalidatePath('/admin/students')
  return { ok: 'Student updated.' }
}

/** Deletes login, profile, student record and (by cascade) that student's marks and portfolios. */
export async function deleteStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const id = s(fd, 'id')
  const admin = createAdminClient()
  const { data: st } = await admin.from('students').select('user_id').eq('id', id).maybeSingle()
  if (!st) return { error: 'Student not found.' }
  const { error } = await admin.from('students').delete().eq('id', id)
  if (error) return { error: error.message }
  if (st.user_id) await admin.auth.admin.deleteUser(st.user_id)
  revalidatePath('/admin/students')
  return { ok: 'Student deleted.' }
}

/* --------------------------- PASSWORD RESET --------------------------- */

export async function resetPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole(['admin'])
  const id = s(fd, 'user_id')
  const password = String(fd.get('password') ?? '')
  if (!id) return { error: 'This account has no login.' }
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' }
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.updateUserById(id, { password })
  if (error) return { error: error.message }
  return { ok: 'Password updated.' }
}

/* ------------------------------ SUBJECTS ------------------------------ */

export async function createSubject(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(['admin'])
  const name = s(fd, 'name')
  const code = s(fd, 'code').toUpperCase()
  if (!name || !code) return { error: 'Name and code are required.' }
  const { error } = await supabase
    .from('subjects')
    .insert({ name, code, grades: fd.getAll('grades').map(String) })
  if (error) return { error: error.message }
  revalidatePath('/admin/subjects')
  return { ok: `${name} added.` }
}

export async function deleteSubject(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(['admin'])
  const { error } = await supabase.from('subjects').delete().eq('id', s(fd, 'id'))
  if (error)
    return {
      error: /foreign key|violates/i.test(error.message)
        ? 'This subject already has recorded marks and cannot be deleted.'
        : error.message,
    }
  revalidatePath('/admin/subjects')
  return { ok: 'Subject deleted.' }
}

/* ------------------------- GRADING CONFIGURATION ------------------------- */

export async function updateGradingConfig(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(['admin'])
  const keys = [
    'cat1_weight', 'cat2_weight', 'exam_weight', 'project_weight',
    'cat1_max', 'cat2_max', 'exam_max', 'project_max',
  ] as const
  const v: Record<string, number> = {}
  for (const k of keys) {
    const n = Number(fd.get(k))
    if (!Number.isFinite(n) || n < 0) return { error: `Invalid value for ${k.replace('_', ' ')}.` }
    if (k.endsWith('_max') && n <= 0) return { error: 'Maximum marks must be greater than 0.' }
    v[k] = n
  }
  const sum = v.cat1_weight + v.cat2_weight + v.exam_weight + v.project_weight
  if (Math.abs(sum - 100) > 0.001) return { error: `Weights must add up to 100% (currently ${sum}%).` }

  const { error } = await supabase
    .from('grading_config')
    .update({ ...v, updated_at: new Date().toISOString() })
    .eq('id', 1)
  if (error) return { error: error.message }

  const { data: n, error: re } = await supabase.rpc('recompute_all_assessments')
  if (re) return { error: `Saved, but re-grading failed: ${re.message}` }
  revalidatePath('/', 'layout')
  return { ok: `Grading configuration saved. ${n ?? 0} existing assessment(s) re-graded.` }
}
