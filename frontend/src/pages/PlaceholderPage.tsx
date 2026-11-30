import { PackageOpen, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'

interface PlaceholderPageProps {
  title: string
  variant?: 'construction' | 'notFound' | 'noAccess'
}

const messages = {
  construction: 'صفحه در حال ساخت است',
  notFound: 'این نشانی در دسترس نیست.',
  noAccess: 'شما به این بخش دسترسی ندارید',
}

export function PlaceholderPage({ title, variant = 'construction' }: PlaceholderPageProps) {
  const Icon = variant === 'noAccess' ? ShieldAlert : PackageOpen
  return (
    <section>
      <h1 className="text-2xl font-bold leading-tight lg:text-3xl">{title}</h1>
      <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-text-dark/25 dark:bg-charcoal">
        <Icon size={36} className="mb-4 text-accent-strong dark:text-accent" aria-hidden="true" />
        <p className="text-sm leading-7 text-slate-600 dark:text-text-dark">{messages[variant]}</p>
        {variant === 'construction' ? null : (
          <Link to="/" className="add-product mt-5">
            بازگشت به داشبورد
          </Link>
        )}
      </div>
    </section>
  )
}
