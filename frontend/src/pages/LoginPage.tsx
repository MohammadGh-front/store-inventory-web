import { useState, type FormEvent } from 'react'
import { errorDetail } from '../api'
import { useAuth } from '../auth-context'
import { AuthLayout } from '../components/AuthLayout'

function loginError(error: unknown): string {
  const detail = errorDetail(error)
  if (detail.code === 'invalid_credentials') return 'نام کاربری یا رمز عبور اشتباه است.'
  if (detail.code === 'account_locked') {
    const minutes = (detail.retry_after_minutes ?? 15).toLocaleString('fa-IR')
    return `حساب شما به دلیل تلاش‌های ناموفق قفل شده است. ${minutes} دقیقه دیگر دوباره تلاش کنید.`
  }
  if (detail.code === 'network_error') return 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.'
  return 'ورود انجام نشد. دوباره تلاش کنید.'
}

export function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username, password)
    } catch (caught) {
      setError(loginError(caught))
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="ورود">
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="username" className="field-label">
            نام کاربری
          </label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="password" className="field-label">
            رمز عبور
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            dir="ltr"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="field-input"
          />
        </div>
        {error ? (
          <p role="alert" className="form-error">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={busy || !username || !password} className="primary-button">
          {busy ? 'در حال ورود…' : 'ورود'}
        </button>
      </form>
    </AuthLayout>
  )
}
