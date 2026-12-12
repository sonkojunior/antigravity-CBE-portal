'use client'

import { useMemo, useState, useTransition } from 'react'
import { Calculator, Save, Send } from 'lucide-react'
import { GradeBadge } from '@/components/GradeBadge'
import { computeResult, parseMark, validateMarks, type GradingConfig, type Marks } from '@/lib/grading'
import { fmtDate } from '@/lib/constants'
import { saveMarks, type SavedRow } from '@/app/teacher/actions'

export interface GridStudent {
  id: string
  admission_no: string
  full_name: string
}
export interface InitialRow {
  cat1: number | null
  cat2: number | null
  exam: number | null
  project: number | null
  published: boolean
  updated_at: string | null
  entered_by_name: string | null
}

type Field = 'cat1' | 'cat2' | 'exam' | 'project'
const FIELDS: { key: Field; label: string; w: keyof GradingConfig; m: keyof GradingConfig }[] = [
  { key: 'cat1', label: 'CAT 1', w: 'cat1_weight', m: 'cat1_max' },
  { key: 'cat2', label: 'CAT 2', w: 'cat2_weight', m: 'cat2_max' },
  { key: 'exam', label: 'Main Exam', w: 'exam_weight', m: 'exam_max' },
  { key: 'project', label: 'Project', w: 'project_weight', m: 'project_max' },
]

type Cell = Record<Field, string>

export function MarksGrid({
  students,
  initial,
  config,
  subjectId,
  term,
  year,
}: {
  students: GridStudent[]
  initial: Record<string, InitialRow>
  config: GradingConfig
  subjectId: string
  term: number
  year: number
}) {
  const [values, setValues] = useState<Record<string, Cell>>(() =>
    Object.fromEntries(
      students.map((s) => {
        const r = initial[s.id]
        const c: Cell = {
          cat1: r?.cat1 != null ? String(r.cat1) : '',
          cat2: r?.cat2 != null ? String(r.cat2) : '',
          exam: r?.exam != null ? String(r.exam) : '',
          project: r?.project != null ? String(r.project) : '',
        }
        return [s.id, c]
      })
    )
  )
  const [meta, setMeta] = useState<Record<string, Pick<InitialRow, 'published' | 'updated_at' | 'entered_by_name'>>>(
    () => Object.fromEntries(students.map((s) => [s.id, {
      published: initial[s.id]?.published ?? false,
      updated_at: initial[s.id]?.updated_at ?? null,
      entered_by_name: initial[s.id]?.entered_by_name ?? null,
    }]))
  )
  const [dirty, setDirty] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const marksOf = (id: string): Marks => ({
    cat1: parseMark(values[id].cat1),
    cat2: parseMark(values[id].cat2),
    exam: parseMark(values[id].exam),
    project: parseMark(values[id].project),
  })

  // Instant, client-side live calculation (the DB trigger re-computes authoritatively on save)
  const results = useMemo(
    () => Object.fromEntries(students.map((s) => [s.id, computeResult(marksOf(s.id), config)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values, config, students]
  )

  const rowErrors = useMemo(
    () => Object.fromEntries(students.map((s) => [s.id, validateMarks(marksOf(s.id), config)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values, config, students]
  )
  const anyInvalid = Object.values(rowErrors).some(Boolean)

  const setCell = (id: string, f: Field, v: string) => {
    setValues((p) => ({ ...p, [id]: { ...p[id], [f]: v } }))
    setDirty((p) => new Set(p).add(id))
  }

  const hasMarks = (id: string) => Object.values(marksOf(id)).some((v) => v != null)

  const applySaved = (rows: SavedRow[]) => {
    setValues((p) => {
      const n = { ...p }
      rows.forEach((r) => {
        n[r.student_id] = {
          cat1: r.cat1 != null ? String(r.cat1) : '',
          cat2: r.cat2 != null ? String(r.cat2) : '',
          exam: r.exam != null ? String(r.exam) : '',
          project: r.project != null ? String(r.project) : '',
        }
      })
      return n
    })
    setMeta((p) => {
      const n = { ...p }
      rows.forEach((r) => (n[r.student_id] = { published: r.published, updated_at: r.updated_at, entered_by_name: r.entered_by_name }))
      return n
    })
  }

  const run = (scope: 'dirty' | 'all', publish: boolean, okText: string) => {
    if (anyInvalid) return setMsg({ type: 'err', text: 'Fix the highlighted marks first.' })
    const ids = students.map((s) => s.id).filter((id) => hasMarks(id) && (scope === 'all' || dirty.has(id)))
    if (!ids.length) return setMsg({ type: 'err', text: 'No marks to save.' })
    setMsg(null)
    startTransition(async () => {
      const res = await saveMarks(
        { subjectId, term, year, rows: ids.map((id) => ({ studentId: id, ...marksOf(id) })) },
        publish
      )
      if (res.error) return setMsg({ type: 'err', text: res.error })
      applySaved(res.rows ?? [])
      setDirty(new Set())
      setMsg({
        type: 'ok',
        text: `${okText} (${res.rows?.length ?? 0} learners${res.filled ? `; ${res.filled} project mark(s) filled from portfolio scores` : ''}).`,
      })
    })
  }

  const focusCell = (row: number, col: number) =>
    document.getElementById(`cell-${row}-${col}`)?.focus()

  const gradedCount = students.filter((s) => results[s.id].level).length
  const publishedCount = students.filter((s) => meta[s.id].published).length

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <button className="btn" disabled={pending || dirty.size === 0} onClick={() => run('dirty', false, 'Changes saved')}>
          <Save className="h-4 w-4" /> Save changes{dirty.size ? ` (${dirty.size})` : ''}
        </button>
        <button className="btn" disabled={pending} onClick={() => run('all', false, 'Auto-grade complete')}>
          <Calculator className="h-4 w-4" /> Run Auto-Grade
        </button>
        <button
          className="btn btn-primary"
          disabled={pending}
          onClick={() => {
            if (window.confirm('Compute grades for the whole class and publish them to students?'))
              run('all', true, 'Term grades computed and published')
          }}
        >
          <Send className="h-4 w-4" /> Compute &amp; Publish Term Grades
        </button>
        <span className="ml-auto text-sm text-slate-500">
          {gradedCount}/{students.length} graded · {publishedCount} published
        </span>
      </div>

      {msg && (
        <p role="status" className={`rounded px-3 py-2 text-sm ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
          {msg.text}
        </p>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[900px]">
          <thead className="border-b bg-slate-50">
            <tr>
              <th className="th">Adm. No</th>
              <th className="th">Learner</th>
              {FIELDS.map((f) => (
                <th key={f.key} className="th text-center">
                  {f.label}
                  <div className="font-normal normal-case text-slate-400">/{config[f.m]} · {config[f.w]}%</div>
                </th>
              ))}
              <th className="th text-center">Total %</th>
              <th className="th text-center">Points</th>
              <th className="th text-center">Level</th>
              <th className="th">Last updated</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {students.map((s, row) => {
              const r = results[s.id]
              const err = rowErrors[s.id]
              return (
                <tr key={s.id} className={dirty.has(s.id) ? 'bg-amber-50/60' : ''}>
                  <td className="td font-mono text-xs">{s.admission_no}</td>
                  <td className="td font-medium">{s.full_name}</td>
                  {FIELDS.map((f, col) => (
                    <td key={f.key} className="px-1 py-1">
                      <input
                        id={`cell-${row}-${col}`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={config[f.m]}
                        step="0.01"
                        value={values[s.id][f.key]}
                        aria-label={`${f.label} for ${s.full_name}`}
                        onChange={(e) => setCell(s.id, f.key, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusCell(row + 1, col) }
                          if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(row - 1, col) }
                        }}
                        className={`w-full rounded border px-2 py-1.5 text-center text-sm focus:outline-none focus:ring-1 focus:ring-emerald-600 ${err ? 'border-red-400 bg-red-50' : 'border-slate-200'}`}
                      />
                    </td>
                  ))}
                  <td className="td text-center font-semibold">{r.total != null ? r.total.toFixed(2) : '—'}</td>
                  <td className="td text-center">{r.points ?? '—'}</td>
                  <td className="td text-center"><GradeBadge level={r.level} /></td>
                  <td className="td text-xs text-slate-500">
                    {err ? <span className="text-red-600">{err}</span> : (
                      <>
                        {fmtDate(meta[s.id].updated_at)}
                        {meta[s.id].entered_by_name && <div>{meta[s.id].entered_by_name}</div>}
                        {meta[s.id].published && <span className="font-semibold text-emerald-700">Published</span>}
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="no-print text-xs text-slate-500">
        Tip: Enter / ↓ / ↑ move between rows. A blank Project mark is filled from the learner’s Project Portfolio score when you save.
      </p>
    </div>
  )
}
