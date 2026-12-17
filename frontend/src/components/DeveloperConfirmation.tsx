import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { developerError, type Confirmation } from '../developer'

export interface ConfirmationTask {
  title: string
  description: string
  target: string
  successMessage?: string
  submit: (confirmation: Confirmation) => Promise<unknown>
}

/** Native modal provides focus trapping, Escape and an inert page behind it. */
export function DeveloperConfirmation({
  task,
  onClose,
  onSuccess,
}: {
  task: ConfirmationTask
  onClose: () => void
  onSuccess: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [password, setPassword] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const mutation = useMutation({
    mutationFn: async () => {
      const secret = password
      setPassword('')
      return task.submit({ confirmed: true, current_password: secret })
    },
    onSuccess,
    // Drop the resolved response/error (Axios config can contain the submitted password).
    gcTime: 0,
  })
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirmation-title"
      onCancel={(event) => {
        if (mutation.isPending) event.preventDefault()
        else onClose()
      }}
      className="w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-surface-light p-6 text-charcoal backdrop:bg-black/60 dark:bg-charcoal dark:text-text-dark"
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (confirmed) mutation.mutate()
        }}
      >
        <h2 id="confirmation-title" className="text-xl font-bold">
          {task.title}
        </h2>
        <p className="text-sm leading-7">{task.description}</p>
        <p
          dir="auto"
          className="break-all rounded-lg border border-slate-300 p-3 text-sm dark:border-text-dark/25"
        >
          {task.target}
        </p>
        <label className="block text-sm font-medium" htmlFor="developer-password">
          رمز عبور فعلی
        </label>
        <input
          id="developer-password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="field-input"
          disabled={mutation.isPending}
        />
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            disabled={mutation.isPending}
            className="mt-2 size-4"
          />
          هدف و پیامد این عملیات را بررسی کرده‌ام و تأیید می‌کنم.
        </label>
        {mutation.isError ? (
          <p role="alert" className="form-error">
            {developerError(mutation.error)}
          </p>
        ) : null}
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!confirmed || !password || mutation.isPending}
            className="primary-button"
          >
            {mutation.isPending ? 'در حال ثبت…' : 'تأیید و اجرا'}
          </button>
          <button
            type="button"
            disabled={mutation.isPending}
            onClick={onClose}
            className="secondary-button"
          >
            انصراف
          </button>
        </div>
      </form>
    </dialog>
  )
}
