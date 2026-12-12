'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { HOME } from '@/lib/constants'
import type { ActionState } from '@/lib/types'

export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  const identifier = String(fd.get('identifier') ?? '').trim()
  const password = String(fd.get('password') ?? '')
  if (!identifier || !password) return { error: 'Enter your email or admission number and your password.' }

  let email = identifier.toLowerCase()
  if (!identifier.includes('@')) {
    // Admission-number login: resolve to the auth email with the service role (caller is not signed in yet)
    const admin = createAdminClient()
    const { data } = await admin
      .from('profiles')
      .select('email')
      .eq('admission_no', identifier.toUpperCase())
      .eq('role', 'student')
      .maybeSingle()
    if (!data?.email) return { error: 'Invalid login details.' }
    email = data.email
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    // Disabled accounts are banned in Supabase Auth, so sign-in itself is refused
    if (/banned/i.test(error.message)) redirect('/suspended')
    return { error: 'Invalid login details.' }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role,status')
    .eq('id', data.user.id)
    .maybeSingle()

  if (!profile) {
    await supabase.auth.signOut()
    return { error: 'No portal profile exists for this account. Contact the Admin Office.' }
  }
  if (profile.status === 'disabled') {
    await supabase.auth.signOut()
    redirect('/suspended')
  }
  redirect(HOME[profile.role as keyof typeof HOME])
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
