import { KeyRound, LogOut } from 'lucide-react'
import { Link } from 'react-router'
import { roleLabels, useAuth, useUser } from '../auth-context'

/** Read-only apart from the password change: names are changed by the Developer only (D134). */
export function ProfilePage() {
  const { logout } = useAuth()
  const user = useUser()
  const rows = [
    { label: 'نام', value: user.display_name },
    { label: 'نام کاربری', value: user.username },
    { label: 'نقش', value: roleLabels[user.role] },
  ]

  return (
    <section>
      <h1 className="text-2xl font-bold leading-tight lg:text-3xl">پروفایل</h1>
      <dl className="mt-6 max-w-md divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-text-dark/15 dark:border-text-dark/15 dark:bg-charcoal">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 px-5 py-4">
            <dt className="text-sm text-slate-600 dark:text-text-dark">{row.label}</dt>
            <dd className="text-sm font-bold">{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex max-w-md flex-col gap-3 sm:flex-row">
        <Link to="/change-password" className="secondary-button sm:w-auto">
          <KeyRound size={20} aria-hidden="true" />
          تغییر رمز عبور
        </Link>
        <button type="button" onClick={() => void logout()} className="secondary-button sm:w-auto">
          <LogOut size={20} aria-hidden="true" />
          خروج از حساب
        </button>
      </div>
    </section>
  )
}
