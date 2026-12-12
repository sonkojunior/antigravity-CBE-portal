export const GRADES = Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)

/** Students who log in with an admission number get a synthetic auth email on this domain. */
export const STUDENT_EMAIL_DOMAIN = 'students.cbcportal.local'

export const HOME = { admin: '/admin', teacher: '/teacher', student: '/student' } as const

export const COMPETENCIES = [
  'Communication and Collaboration',
  'Critical Thinking and Problem Solving',
  'Creativity and Imagination',
  'Citizenship',
  'Digital Literacy',
  'Learning to Learn',
  'Self-Efficacy',
]

export const TERMS = [1, 2, 3]

/** Kenyan school terms: T1 Jan–Apr, T2 May–Aug, T3 Sep–Dec. */
export function currentTerm(d = new Date()): number {
  const m = d.getMonth()
  return m <= 3 ? 1 : m <= 7 ? 2 : 3
}

export function syntheticEmail(admissionNo: string): string {
  return `${admissionNo.toLowerCase().replace(/[^a-z0-9]/g, '')}@${STUDENT_EMAIL_DOMAIN}`
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Nairobi',
  }).format(new Date(iso))
}
