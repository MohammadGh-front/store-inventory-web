import { PackageOpen } from 'lucide-react'
import { Link } from 'react-router'

interface PlaceholderPageProps {
  title: string
  notFound?: boolean
}

export function PlaceholderPage({ title, notFound = false }: PlaceholderPageProps) {
  return (
    <section>
      <h1 className="text-2xl font-bold leading-tight lg:text-3xl">{title}</h1>
      <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-text-dark/25 dark:bg-charcoal">
        <PackageOpen
          size={36}
          className="mb-4 text-accent-strong dark:text-accent"
          aria-hidden="true"
        />
        <p className="text-sm leading-7 text-slate-600 dark:text-text-dark">
          {notFound ? 'این نشانی در دسترس نیست.' : 'صفحه در حال ساخت است'}
        </p>
        {notFound ? (
          <Link to="/" className="add-product mt-5">
            بازگشت به داشبورد
          </Link>
        ) : null}
      </div>
    </section>
  )
}
