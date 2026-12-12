import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { HOME } from '@/lib/constants'
import { configFromRow, type GradingConfig } from '@/lib/grading'
import type { Profile, Role } from '@/lib/types'

export const getSession = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  let profile: Profile | null = null
  if (user) {
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
    profile = (data as Profile | null) ?? null
  }
  return { supabase, user, profile }
})

/**
 * Gate for pages AND server actions (defence in depth – middleware is not the only check).
 * Disabled accounts are bounced to /suspended; wrong roles to their own home.
 */
export async function requireRole(roles: Role[]) {
  const { supabase, user, profile } = await getSession()
  if (!user || !profile) redirect('/login')
  if (profile.status === 'disabled') redirect('/suspended')
  if (!roles.includes(profile.role)) redirect(HOME[profile.role])
  return { supabase, user, profile }
}

export async function getGradingConfig(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<GradingConfig> {
  const { data } = await supabase.from('grading_config').select('*').eq('id', 1).maybeSingle()
  return configFromRow(data)
}

/** Short-lived signed URLs for private evidence files. */
export async function signEvidence(
  supabase: Awaited<ReturnType<typeof createClient>>,
  paths: (string | null)[]
): Promise<Record<string, string>> {
  const clean = paths.filter((p): p is string => !!p)
  if (!clean.length) return {}
  const { data } = await supabase.storage.from('evidence').createSignedUrls(clean, 3600)
  const out: Record<string, string> = {}
  data?.forEach((d) => {
    if (d.path && d.signedUrl) out[d.path] = d.signedUrl
  })
  return out
}
