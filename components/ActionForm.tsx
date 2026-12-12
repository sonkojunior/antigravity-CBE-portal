'use client'

import { createContext, useActionState, useContext, useEffect, useRef, useTransition } from 'react'
import type { ActionState } from '@/lib/types'

const PendingCtx = createContext(false)

/**
 * Form wrapper around a server action. Keeps typed input on error (React 19 would
 * otherwise reset the form), shows error/success messages, optional confirm dialog.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  confirmMessage,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>
  children: React.ReactNode
  className?: string
  resetOnSuccess?: boolean
  confirmMessage?: string
}) {
  const [state, formAction, pending] = useActionState(action, {} as ActionState)
  const [, startTransition] = useTransition()
  const ref = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset()
  }, [state, resetOnSuccess])

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault()
        if (confirmMessage && !window.confirm(confirmMessage)) return
        const fd = new FormData(e.currentTarget)
        startTransition(() => formAction(fd))
      }}
    >
      <PendingCtx.Provider value={pending}>{children}</PendingCtx.Provider>
      {state.error && (
        <p role="alert" className="mt-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="mt-2 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {state.ok}
        </p>
      )}
    </form>
  )
}

export function SubmitButton({
  children,
  className = 'btn btn-primary',
  pendingText = 'Working…',
}: {
  children: React.ReactNode
  className?: string
  pendingText?: string
}) {
  const pending = useContext(PendingCtx)
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  )
}
