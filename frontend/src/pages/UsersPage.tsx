import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, errorDetail } from '../api'

interface Account {
  id: number
  username: string
  display_name: string
  role: 'admin' | 'staff'
  is_active: boolean
}
const KEY = ['managed-users'] as const
const errors: Record<string, string> = {
  username_taken: 'این نام کاربری قبلاً ثبت شده است.',
  invalid_username: 'نام کاربری باید ۳ تا ۳۲ نویسه و شامل حرف، عدد، نقطه، خط تیره یا زیرخط باشد.',
  weak_password: 'رمز عبور باید حداقل ۸ نویسه و شامل حروف بزرگ، کوچک و عدد باشد.',
  password_mismatch: 'رمز عبور و تکرار آن یکسان نیستند.',
  protected_account: 'حذف این حساب مجاز نیست.',
  account_not_found: 'حساب پیدا نشد؛ فهرست را تازه‌سازی کنید.',
}

export function UsersPage() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get<Account[]>('/users')).data,
  })
  const [role, setRole] = useState<'admin' | 'staff' | null>(null)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [confirm, setConfirm] = useState<Account | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: async (target: Account) =>
      (await api.delete<{ outcome: string }>(`/users/${target.id}`, { data: { confirmed: true } }))
        .data,
    onSuccess: async (data) => {
      setConfirm(null)
      setNotice(
        data.outcome === 'deactivated'
          ? 'حساب به دلیل داشتن سابقه غیرفعال شد؛ سابقه آن حفظ شده است.'
          : 'حساب حذف شد.',
      )
      await queryClient.invalidateQueries({ queryKey: KEY })
    },
  })
  async function submit(event: FormEvent) {
    event.preventDefault()
    setNotice(null)
    setCreateError(null)
    setCreating(true)
    // Keep credential-bearing Axios responses/errors out of React Query's cache.
    try {
      await api.post('/users', {
        username,
        display_name: displayName,
        role,
        password,
        password_confirmation: repeat,
      })
      setRole(null)
      setPassword('')
      setRepeat('')
      setUsername('')
      setDisplayName('')
      setNotice('حساب ایجاد شد؛ رمز موقت باید در اولین ورود تغییر کند.')
      await queryClient.invalidateQueries({ queryKey: KEY })
    } catch (error) {
      setCreateError(errors[errorDetail(error).code] ?? 'ایجاد حساب انجام نشد. دوباره تلاش کنید.')
    } finally {
      setCreating(false)
    }
  }
  function start(value: 'admin' | 'staff') {
    setCreateError(null)
    setPassword('')
    setRepeat('')
    setRole(value)
  }
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold">مدیریت کاربران</h1>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          className={`${role === 'admin' ? 'primary-button' : 'secondary-button'} w-auto`}
          aria-pressed={role === 'admin'}
          disabled={creating}
          onClick={() => start('admin')}
        >
          ایجاد ادمین
        </button>
        <button
          type="button"
          className={`${role === 'staff' ? 'primary-button' : 'secondary-button'} w-auto`}
          aria-pressed={role === 'staff'}
          disabled={creating}
          onClick={() => start('staff')}
        >
          ایجاد کاربر معمولی
        </button>
      </div>
      {notice ? (
        <p role="status" className="mt-4 text-sm leading-7">
          {notice}
        </p>
      ) : null}
      {role ? (
        <form
          onSubmit={submit}
          className="mt-5 space-y-4 rounded-2xl border border-slate-300 p-4 dark:border-text-dark/25"
        >
          <h2 className="text-lg font-bold">
            {role === 'admin' ? 'ایجاد ادمین' : 'ایجاد کاربر معمولی'}
          </h2>
          <div>
            <label className="field-label" htmlFor="account-username">
              نام کاربری
            </label>
            <input
              id="account-username"
              className="field-input"
              autoComplete="off"
              required
              maxLength={32}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="account-name">
              نام نمایشی
            </label>
            <input
              id="account-name"
              className="field-input"
              required
              maxLength={100}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="account-password">
              رمز عبور موقت
            </label>
            <input
              id="account-password"
              type="password"
              autoComplete="new-password"
              dir="ltr"
              className="field-input"
              required
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="account-repeat">
              تکرار رمز عبور موقت
            </label>
            <input
              id="account-repeat"
              type="password"
              autoComplete="new-password"
              dir="ltr"
              className="field-input"
              required
              minLength={8}
              maxLength={128}
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
            />
          </div>
          {createError ? (
            <p role="alert" className="form-error">
              {createError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button className="primary-button w-auto" disabled={creating}>
              ثبت حساب
            </button>
            <button
              type="button"
              className="secondary-button w-auto"
              disabled={creating}
              onClick={() => {
                setRole(null)
                setPassword('')
                setRepeat('')
              }}
            >
              انصراف
            </button>
          </div>
        </form>
      ) : null}
      {query.isPending ? (
        <p role="status" className="mt-5">
          در حال بارگذاری کاربران…
        </p>
      ) : query.isError ? (
        <div role="alert" className="form-error mt-5">
          کاربران بارگذاری نشدند.{' '}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            تلاش دوباره
          </button>
        </div>
      ) : (
        <ul aria-label="کاربران" className="mt-5 space-y-3">
          {query.data.map((account) => (
            <li
              key={account.id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 p-4 dark:border-text-dark/25"
            >
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <h2 className="font-bold">{account.display_name}</h2>
                <p className="text-sm leading-7">
                  <bdi>{account.username}</bdi> —{' '}
                  {account.role === 'admin' ? 'ادمین' : 'کاربر معمولی'} —{' '}
                  {account.is_active ? 'فعال' : 'غیرفعال'}
                </p>
              </div>
              <button
                type="button"
                className="secondary-button w-auto"
                aria-label={`حذف حساب ${account.username}`}
                onClick={() => {
                  setConfirm(account)
                  remove.reset()
                }}
              >
                حذف
              </button>
              {confirm?.id === account.id ? (
                <div
                  className="w-full space-y-3"
                  role="group"
                  aria-label={`تأیید حذف ${account.username}`}
                >
                  <p className="text-sm leading-7">
                    حذف این حساب را تأیید می‌کنید؟ حساب دارای سابقه غیرفعال می‌شود.
                  </p>
                  {remove.isError ? (
                    <p role="alert" className="form-error">
                      {errors[errorDetail(remove.error).code] ?? 'حذف انجام نشد. دوباره تلاش کنید.'}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      className="primary-button w-auto"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(account)}
                    >
                      تأیید حذف حساب
                    </button>
                    <button
                      type="button"
                      className="secondary-button w-auto"
                      disabled={remove.isPending}
                      onClick={() => setConfirm(null)}
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
