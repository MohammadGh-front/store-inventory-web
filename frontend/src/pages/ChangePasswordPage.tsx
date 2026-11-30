import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { errorDetail } from '../api'
import { useAuth } from '../auth-context'
import { AuthLayout } from '../components/AuthLayout'

const problemMessages: Record<string, string> = {
  too_short: 'رمز عبور جدید باید حداقل ۸ نویسه باشد.',
  too_long: 'رمز عبور جدید بیش از حد طولانی است.',
  needs_uppercase: 'رمز عبور جدید باید حرف بزرگ انگلیسی داشته باشد.',
  needs_lowercase: 'رمز عبور جدید باید حرف کوچک انگلیسی داشته باشد.',
  needs_digit: 'رمز عبور جدید باید عدد داشته باشد.',
  same_as_current: 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.',
}

function changeErrors(error: unknown): string[] {
  const detail = errorDetail(error)
  if (detail.code === 'invalid_current_password') return ['رمز عبور فعلی اشتباه است.']
  if (detail.code === 'weak_password') {
    return (detail.problems ?? []).map(
      (problem) => problemMessages[problem] ?? 'رمز عبور جدید پذیرفته نشد.',
    )
  }
  if (detail.code === 'network_error') return ['ارتباط با سرور برقرار نشد. دوباره تلاش کنید.']
  return ['تغییر رمز عبور انجام نشد. دوباره تلاش کنید.']
}

/** `forced` is the first-login and after-reset mode: nothing else is reachable until it succeeds. */
function ChangePasswordForm({ forced }: { forced: boolean }) {
  const { changePassword, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setDone(false)
    if (next !== repeat) {
      setErrors(['تکرار رمز عبور جدید با آن یکسان نیست.'])
      return
    }
    setBusy(true)
    setErrors([])
    try {
      await changePassword(current, next)
    } catch (caught) {
      setErrors(changeErrors(caught))
      setBusy(false)
      return
    }
    if (forced) {
      const from = (location.state as { from?: string } | null)?.from
      navigate(from ?? '/', { replace: true })
      return
    }
    setCurrent('')
    setNext('')
    setRepeat('')
    setDone(true)
    setBusy(false)
  }

  const fields = [
    {
      id: 'current-password',
      label: forced ? 'رمز عبور موقت' : 'رمز عبور فعلی',
      autoComplete: 'current-password',
      value: current,
      onChange: setCurrent,
    },
    {
      id: 'new-password',
      label: 'رمز عبور جدید',
      autoComplete: 'new-password',
      value: next,
      onChange: setNext,
    },
    {
      id: 'repeat-password',
      label: 'تکرار رمز عبور جدید',
      autoComplete: 'new-password',
      value: repeat,
      onChange: setRepeat,
    },
  ]

  return (
    <form onSubmit={submit} className="mt-6 max-w-sm space-y-4" noValidate>
      {fields.map((field) => (
        <div key={field.id}>
          <label htmlFor={field.id} className="field-label">
            {field.label}
          </label>
          <input
            id={field.id}
            type="password"
            autoComplete={field.autoComplete}
            required
            dir="ltr"
            aria-describedby={field.id === 'new-password' ? 'password-rules' : undefined}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
            className="field-input"
          />
        </div>
      ))}
      <p id="password-rules" className="text-xs leading-6 text-slate-600 dark:text-text-dark">
        حداقل ۸ نویسه، شامل حرف بزرگ و کوچک انگلیسی و عدد.
      </p>
      {errors.length > 0 ? (
        <ul role="alert" className="form-error list-none space-y-1">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      {done ? (
        <p
          role="status"
          className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm leading-6"
        >
          رمز عبور تغییر کرد. دستگاه‌های دیگر از حساب شما خارج شدند.
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy || !current || !next || !repeat}
        className="primary-button"
      >
        {busy ? 'در حال ذخیره…' : 'تغییر رمز عبور'}
      </button>
      {forced ? (
        <button type="button" onClick={() => void logout()} className="secondary-button">
          خروج از حساب
        </button>
      ) : null}
    </form>
  )
}

export function ChangePasswordPage() {
  return (
    <section>
      <h1 className="text-2xl font-bold leading-tight lg:text-3xl">تغییر رمز عبور</h1>
      <ChangePasswordForm forced={false} />
    </section>
  )
}

export function ForcedPasswordChangePage() {
  return (
    <AuthLayout title="تغییر رمز عبور">
      <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-text-dark">
        برای ادامه باید رمز عبور موقت خود را تغییر دهید.
      </p>
      <ChangePasswordForm forced />
    </AuthLayout>
  )
}
