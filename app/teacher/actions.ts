'use server'

import { revalidatePath } from 'next/cache'
import { getGradingConfig, requireRole } from '@/lib/auth'
import { validateMarks } from '@/lib/grading'
import type { ActionState } from '@/lib/types'

export interface MarkRowInput {
  studentId: string
  cat1: number | null
  cat2: number | null
  exam: number | null
  project: number | null
}

export interface SaveMarksInput {
  subjectId: string
  term: number
  year: number
  rows: MarkRowInput[]
}

export interface SavedRow {
  student_id: string
  cat1: number | null
  cat2: number | null
  exam: number | null
  project: number | null
  total: number | null
  points: number | null
  level: 'EE' | 'ME' | 'AE' | 'BE' | null
  published: boolean
  updated_at: string
  entered_by_name: string | null
}

/**
 * Upserts marks. total / points / level are computed by the DB trigger (authoritative),
 * and RLS ensures a teacher can only write to their assigned grades + subjects.
 * `publish = true` is the "Compute & Publish Term Grades" command.
 */
export async function saveMarks(
  input: SaveMarksInput,
  publish: boolean
): Promise<{ error?: string; rows?: SavedRow[]; filled?: number }> {
  const { supabase } = await requireRole(['teacher', 'admin'])

  const { subjectId, term, year, rows } = input
  if (!subjectId || ![1, 2, 3].includes(term) || !Number.isInteger(year)) return { error: 'Invalid selection.' }
  if (!Array.isArray(rows) || rows.length === 0) return { error: 'Nothing to save.' }
  if (rows.length > 500) return { error: 'Too many rows in one save.' }

  const cfg = await getGradingConfig(supabase)
  for (const r of rows) {
    const msg = validateMarks(r, cfg)
    if (msg) return { error: msg }
  }

  // Blank project mark → fall back to the learner's recorded portfolio score for this subject/term
  const { data: ports } = await supabase
    .from('project_portfolios')
    .select('student_id,score,created_at')
    .eq('subject_id', subjectId)
    .eq('term', term)
    .eq('year', year)
    .in('student_id', rows.map((r) => r.studentId))
    .not('score', 'is', null)
    .order('created_at', { ascending: false })
  const portfolioScore = new Map<string, number>()
  ;(ports ?? []).forEach((p: { student_id: string; score: number }) => {
    if (!portfolioScore.has(p.student_id)) portfolioScore.set(p.student_id, Number(p.score))
  })

  let filled = 0
  const records = rows.map((r) => {
    let project = r.project
    const fallback = portfolioScore.get(r.studentId)
    if (project == null && fallback != null && fallback <= cfg.project_max) {
      project = fallback
      filled++
    }
    return {
      student_id: r.studentId,
      subject_id: subjectId,
      term,
      year,
      cat1: r.cat1,
      cat2: r.cat2,
      exam: r.exam,
      project,
      ...(publish ? { published: true } : {}),
    }
  })

  const { data, error } = await supabase
    .from('assessments')
    .upsert(records, { onConflict: 'student_id,subject_id,term,year' })
    .select('student_id,cat1,cat2,exam,project,total,points,level,published,updated_at,entered_by_name')

  if (error) {
    return {
      error: /row-level security/i.test(error.message)
        ? 'You are not assigned to this grade/subject, or your account is not active.'
        : error.message,
    }
  }
  revalidatePath('/teacher')
  return { rows: (data ?? []) as SavedRow[], filled }
}

/* ------------------------------ PORTFOLIOS ------------------------------ */

const MAX_FILE = 4 * 1024 * 1024
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

export async function createPortfolio(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(['teacher', 'admin'])
  const cfg = await getGradingConfig(supabase)

  const student_id = s(fd, 'student_id')
  const subject_id = s(fd, 'subject_id')
  const title = s(fd, 'title')
  const term = Number(fd.get('term'))
  const year = Number(fd.get('year'))
  const scoreRaw = s(fd, 'score')
  const score = scoreRaw === '' ? null : Number(scoreRaw)
  const evidence_url = s(fd, 'evidence_url') || null

  if (!student_id || !subject_id || !title) return { error: 'Student, subject and project title are required.' }
  if (![1, 2, 3].includes(term) || !Number.isInteger(year)) return { error: 'Invalid term or year.' }
  if (score != null && (!Number.isFinite(score) || score < 0 || score > cfg.project_max))
    return { error: `Project score must be between 0 and ${cfg.project_max}.` }
  if (evidence_url && !/^https?:\/\//i.test(evidence_url)) return { error: 'Evidence link must start with http:// or https://' }

  let evidence_path: string | null = null
  const file = fd.get('evidence_file')
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE) return { error: 'Evidence file must be 4 MB or smaller.' }
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)
    evidence_path = `${student_id}/${crypto.randomUUID()}-${safe}`
    const { error: ue } = await supabase.storage
      .from('evidence')
      .upload(evidence_path, file, { contentType: file.type || 'application/octet-stream' })
    if (ue) return { error: `Upload failed: ${ue.message}` }
  }

  const { error } = await supabase.from('project_portfolios').insert({
    student_id,
    subject_id,
    term,
    year,
    title,
    competency_strand: s(fd, 'competency_strand') || null,
    remarks: s(fd, 'remarks') || null,
    score,
    evidence_url,
    evidence_path,
  })
  if (error) {
    if (evidence_path) await supabase.storage.from('evidence').remove([evidence_path])
    return {
      error: /row-level security/i.test(error.message)
        ? 'You are not assigned to this student’s grade or subject.'
        : error.message,
    }
  }
  revalidatePath('/teacher/portfolios')
  return { ok: 'Portfolio entry saved. Blank project marks in the grid will pick up this score.' }
}

export async function deletePortfolio(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(['teacher', 'admin'])
  const id = s(fd, 'id')
  const path = s(fd, 'path')
  const { data, error } = await supabase.from('project_portfolios').delete().eq('id', id).select('id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'Not found or not permitted.' }
  if (path) await supabase.storage.from('evidence').remove([path])
  revalidatePath('/teacher/portfolios')
  return { ok: 'Entry deleted.' }
}
