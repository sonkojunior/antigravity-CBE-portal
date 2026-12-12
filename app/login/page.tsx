import { GraduationCap } from 'lucide-react'
import { ActionForm, SubmitButton } from '@/components/ActionForm'
import { login } from './actions'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const sp = await searchParams
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 to-slate-100 px-4">
      <div className="card w-full max-w-md">
        <div className="mb-6 text-center">
          <GraduationCap className="mx-auto h-10 w-10 text-emerald-700" />
          <h1 className="mt-2 text-xl font-bold">{process.env.NEXT_PUBLIC_SCHOOL_NAME || 'CBC School Portal'}</h1>
          <p className="text-sm text-slate-500">Sign in to continue</p>
        </div>
        {sp.error === 'noprofile' && (
          <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Your account has no portal profile. Contact the Admin Office.
          </p>
        )}
        <ActionForm action={login} className="space-y-4">
          <div>
            <label className="label" htmlFor="identifier">Email or Admission Number</label>
            <input id="identifier" name="identifier" className="input" autoComplete="username" required />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
          </div>
          <SubmitButton className="btn btn-primary w-full" pendingText="Signing in…">
            Sign in
          </SubmitButton>
        </ActionForm>
      </div>
    </div>
  )
}
