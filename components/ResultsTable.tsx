import { GradeBadge } from '@/components/GradeBadge'
import type { Assessment } from '@/lib/types'

export type ResultRow = Assessment & { subjects: { name: string; code: string } | null }

const n = (v: number | null) => (v == null ? '—' : String(Number(v)))

export function ResultsTable({ rows }: { rows: ResultRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[640px]">
        <thead className="border-b bg-slate-50">
          <tr>
            <th className="th">Learning area</th>
            <th className="th text-center">CAT 1</th>
            <th className="th text-center">CAT 2</th>
            <th className="th text-center">Main Exam</th>
            <th className="th text-center">Project</th>
            <th className="th text-center">Total %</th>
            <th className="th text-center">Points</th>
            <th className="th text-center">Level</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.length === 0 && (
            <tr><td className="td text-slate-500" colSpan={8}>No published results for this term yet.</td></tr>
          )}
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="td font-medium">{r.subjects?.name ?? 'Subject'}</td>
              <td className="td text-center">{n(r.cat1)}</td>
              <td className="td text-center">{n(r.cat2)}</td>
              <td className="td text-center">{n(r.exam)}</td>
              <td className="td text-center">{n(r.project)}</td>
              <td className="td text-center font-semibold">{r.total != null ? Number(r.total).toFixed(2) : '—'}</td>
              <td className="td text-center">{r.points ?? '—'}</td>
              <td className="td text-center"><GradeBadge level={r.level} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
