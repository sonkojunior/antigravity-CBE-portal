import { LEVELS, type Level } from '@/lib/grading'

const STYLES: Record<Level, string> = {
  EE: 'bg-emerald-100 text-emerald-800 ring-emerald-300',
  ME: 'bg-sky-100 text-sky-800 ring-sky-300',
  AE: 'bg-amber-100 text-amber-800 ring-amber-300',
  BE: 'bg-red-100 text-red-800 ring-red-300',
}

export function GradeBadge({ level }: { level: Level | null | undefined }) {
  if (!level) return <span className="text-slate-400">—</span>
  return (
    <span
      title={LEVELS[level].label}
      className={`inline-block min-w-[2.25rem] rounded-full px-2 py-0.5 text-center text-xs font-bold ring-1 ${STYLES[level]}`}
    >
      {level}
    </span>
  )
}
