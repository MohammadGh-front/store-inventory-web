import { Clock3, Database, DatabaseBackup, History, MessageCircle, PackageOpen } from 'lucide-react'
import { Link } from 'react-router'

const statistics = ['کل محصولات', 'محصولات ناقص', 'تغییرات امروز', 'آخرین پشتیبان']
const systemItems = [
  { title: 'پایگاه داده', icon: Database },
  { title: 'صف بله', icon: MessageCircle },
  { title: 'پشتیبان‌گیری', icon: DatabaseBackup },
]

export function DashboardPage() {
  return (
    <div className="space-y-6 lg:space-y-8">
      <div>
        <h1 className="text-2xl font-bold leading-tight lg:text-3xl">داشبورد</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-text-dark">
          نمای کلی موجودی و فعالیت‌های فروشگاه
        </p>
      </div>
      <section aria-label="خلاصه موجودی">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 dark:border-text-dark/15 dark:bg-text-dark/15 lg:grid-cols-4">
          {statistics.map((title) => (
            <div key={title} className="bg-white p-4 dark:bg-charcoal sm:p-5 lg:p-6">
              <dt className="text-sm font-medium leading-6 text-slate-600 dark:text-text-dark">
                {title}
              </dt>
              <dd className="mt-3 text-3xl font-semibold leading-none">
                <span aria-hidden="true">—</span>
                <span className="sr-only">داده‌ای موجود نیست</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
        <section
          aria-labelledby="recent-changes-title"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal"
        >
          <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-text-dark/15 sm:px-6">
            <History size={21} className="text-accent-strong dark:text-accent" aria-hidden="true" />
            <h2 id="recent-changes-title" className="text-base font-bold">
              آخرین تغییرات
            </h2>
          </div>
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-8 text-center sm:min-h-72">
            <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-cream text-accent-strong dark:bg-accent/10 dark:text-accent">
              <PackageOpen size={30} aria-hidden="true" />
            </span>
            <p className="max-w-sm text-sm leading-8 text-slate-600 dark:text-text-dark">
              پس از اتصال داده‌ها، آخرین تغییرات محصولات اینجا نمایش داده می‌شود.
            </p>
            <Link
              to="/products"
              className="focus-ring mt-3 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-accent-strong underline decoration-accent-strong/40 underline-offset-4 hover:decoration-accent-strong dark:text-accent dark:decoration-accent/50"
            >
              مشاهده محصولات
            </Link>
          </div>
        </section>
        <section
          aria-labelledby="system-status-title"
          className="rounded-2xl border border-slate-200 bg-surface-light dark:border-text-dark/15 dark:bg-charcoal-deep"
        >
          <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-text-dark/15 sm:px-6">
            <Clock3 size={21} className="text-accent-strong dark:text-accent" aria-hidden="true" />
            <h2 id="system-status-title" className="text-base font-bold">
              وضعیت سیستم
            </h2>
          </div>
          <ul className="divide-y divide-slate-200 px-5 dark:divide-text-dark/15 sm:px-6">
            {systemItems.map(({ title, icon: Icon }) => (
              <li key={title} className="flex min-h-16 flex-wrap items-center gap-3 py-4">
                <Icon
                  size={20}
                  className="shrink-0 text-slate-600 dark:text-text-dark"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium">{title}</span>
                <span className="ms-auto rounded-md bg-slate-200 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-text-dark/10 dark:text-text-dark">
                  به‌زودی
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
