export type Role = 'admin' | 'teacher' | 'student'
export type AccountStatus = 'active' | 'disabled'

export type ActionState = { error?: string; ok?: string }

export interface Profile {
  id: string
  role: Role
  status: AccountStatus
  full_name: string
  email: string | null
  staff_id: string | null
  admission_no: string | null
  assigned_grades: string[]
  assigned_subjects: string[]
  created_at: string
}

export interface Student {
  id: string
  user_id: string | null
  admission_no: string
  full_name: string
  grade: string
  stream: string | null
}

export interface Subject {
  id: string
  name: string
  code: string
  grades: string[]
}

export interface Assessment {
  id: string
  student_id: string
  subject_id: string
  term: number
  year: number
  cat1: number | null
  cat2: number | null
  exam: number | null
  project: number | null
  total: number | null
  points: number | null
  level: 'EE' | 'ME' | 'AE' | 'BE' | null
  published: boolean
  entered_by_name: string | null
  updated_at: string
}

export interface Portfolio {
  id: string
  student_id: string
  subject_id: string | null
  term: number
  year: number
  title: string
  competency_strand: string | null
  remarks: string | null
  score: number | null
  evidence_url: string | null
  evidence_path: string | null
  created_by_name: string | null
  created_at: string
}
