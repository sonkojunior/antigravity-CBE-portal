export type Level = 'EE' | 'ME' | 'AE' | 'BE'

export interface GradingConfig {
  cat1_weight: number
  cat2_weight: number
  exam_weight: number
  project_weight: number
  cat1_max: number
  cat2_max: number
  exam_max: number
  project_max: number
}

export const DEFAULT_CONFIG: GradingConfig = {
  cat1_weight: 15,
  cat2_weight: 15,
  exam_weight: 50,
  project_weight: 20,
  cat1_max: 100,
  cat2_max: 100,
  exam_max: 100,
  project_max: 100,
}

/** Official CBC performance levels. `min` is inclusive. */
export const LEVELS: Record<Level, { label: string; points: number; min: number; range: string }> = {
  EE: { label: 'Exceeding Expectations', points: 4, min: 80, range: '80 – 100%' },
  ME: { label: 'Meeting Expectations', points: 3, min: 60, range: '60 – 79%' },
  AE: { label: 'Approaching Expectations', points: 2, min: 40, range: '40 – 59%' },
  BE: { label: 'Below Expectations', points: 1, min: 0, range: '0 – 39%' },
}
export const LEVEL_ORDER: Level[] = ['EE', 'ME', 'AE', 'BE']

export interface Marks {
  cat1: number | null
  cat2: number | null
  exam: number | null
  project: number | null
}

export interface GradeResult {
  total: number | null
  points: number | null
  level: Level | null
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function levelFromTotal(total: number): Level {
  if (total >= LEVELS.EE.min) return 'EE'
  if (total >= LEVELS.ME.min) return 'ME'
  if (total >= LEVELS.AE.min) return 'AE'
  return 'BE'
}

export const pointsFromLevel = (level: Level) => LEVELS[level].points

/**
 * Weighted total (0-100). Each raw mark is scaled to its component weight:
 *   total = Σ (mark / max × weight).  Blank marks count as 0 but, if every
 * mark is blank, no grade is produced. Mirrors the DB trigger `compute_assessment`.
 */
export function computeResult(marks: Marks, cfg: GradingConfig = DEFAULT_CONFIG): GradeResult {
  const { cat1, cat2, exam, project } = marks
  if (cat1 == null && cat2 == null && exam == null && project == null) {
    return { total: null, points: null, level: null }
  }
  const raw =
    ((cat1 ?? 0) / cfg.cat1_max) * cfg.cat1_weight +
    ((cat2 ?? 0) / cfg.cat2_max) * cfg.cat2_weight +
    ((exam ?? 0) / cfg.exam_max) * cfg.exam_weight +
    ((project ?? 0) / cfg.project_max) * cfg.project_weight
  const total = round2(raw)
  const level = levelFromTotal(total)
  return { total, points: pointsFromLevel(level), level }
}

/** Returns an error message, or null when every mark is within [0, max]. */
export function validateMarks(marks: Marks, cfg: GradingConfig = DEFAULT_CONFIG): string | null {
  const checks: [keyof Marks, string, number][] = [
    ['cat1', 'CAT 1', cfg.cat1_max],
    ['cat2', 'CAT 2', cfg.cat2_max],
    ['exam', 'Main Exam', cfg.exam_max],
    ['project', 'Project', cfg.project_max],
  ]
  for (const [key, label, max] of checks) {
    const v = marks[key]
    if (v == null) continue
    if (!Number.isFinite(v) || v < 0) return `${label} must be a number ≥ 0`
    if (v > max) return `${label} cannot exceed ${max}`
  }
  return null
}

/** Convert an <input> string to a mark ('' → null). */
export function parseMark(v: string): number | null {
  const t = v.trim()
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function configFromRow(row: Record<string, unknown> | null | undefined): GradingConfig {
  if (!row) return DEFAULT_CONFIG
  const out = { ...DEFAULT_CONFIG }
  for (const k of Object.keys(out) as (keyof GradingConfig)[]) {
    const n = Number(row[k])
    if (Number.isFinite(n)) out[k] = n
  }
  return out
}

/** Overall level for a learner from the average of their subject totals. */
export function overallFromTotals(totals: (number | null)[]): { average: number | null; level: Level | null } {
  const valid = totals.filter((t): t is number => t != null)
  if (!valid.length) return { average: null, level: null }
  const average = round2(valid.reduce((a, b) => a + b, 0) / valid.length)
  return { average, level: levelFromTotal(average) }
}
