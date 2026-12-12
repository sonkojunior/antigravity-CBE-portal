import { ShieldAlert } from 'lucide-react'
import { signOut } from '@/app/login/actions'

export default function SuspendedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-red-50 px-4">
      <div className="card w-full max-w-md border-red-200 text-center">
        <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
        <h1 className="mt-3 text-xl font-bold text-red-700">Account Suspended - Contact Admin Office</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your portal access has been placed on hold. You cannot sign in or make changes until the
          Administrator reactivates your account.
        </p>
        <form action={signOut} className="mt-6">
          <button className="btn" type="submit">Back to sign in</button>
        </form>
      </div>
    </div>
  )
}
