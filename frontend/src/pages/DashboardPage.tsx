import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../api'
import { faDateTime, faDigits } from '../format'

interface Dashboard {
  total_products: number
  incomplete_products?: number
  changes_today: number
  bale_outbox?: Record<string, number>
  recent_changes: {
    id: number
    product_name: string
    actor: string | null
    action: string
    created_at: string
  }[]
}
const actions: Record<string, string> = {
  created: 'ثبت محصول',
  updated: 'ویرایش محصول',
  deleted: 'حذف محصول',
  restored: 'بازیابی محصول',
}
const queueLabels: Record<string, string> = {
  pending: 'در انتظار ارسال',
  processing: 'در حال ارسال',
  sent: 'ارسال‌شده',
  failed: 'ناموفق',
  ignored: 'نادیده‌گرفته‌شده',
}
export function DashboardPage() {
  const query = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get<Dashboard>('/dashboard')).data,
    refetchInterval: 30000,
  })
  const data = query.data
  const statistics = data
    ? [
        { title: 'کل محصولات', value: data.total_products },
        ...(data.incomplete_products === undefined
          ? []
          : [{ title: 'محصولات ناقص', value: data.incomplete_products }]),
        { title: 'تغییرات امروز', value: data.changes_today },
        ...(data.bale_outbox
          ? [
              {
                title: 'صف بله',
                value: (data.bale_outbox.pending ?? 0) + (data.bale_outbox.processing ?? 0),
              },
            ]
          : []),
      ]
    : []
  return (
    <div className="space-y-6 lg:space-y-8">
      <div>
        <h1 className="text-2xl font-bold leading-tight lg:text-3xl">داشبورد</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-text-dark">
          نمای کلی موجودی و فعالیت‌های فروشگاه
        </p>
      </div>
      {query.isPending ? <p role="status">در حال دریافت آمار فروشگاه…</p> : null}
      {query.isError ? (
        <p role="alert" className="form-error">
          {data ? 'تازه‌سازی انجام نشد؛ اطلاعات زیر ممکن است قدیمی باشد.' : 'آمار بارگذاری نشد.'}{' '}
          <button type="button" className="min-h-11 underline" onClick={() => void query.refetch()}>
            تلاش دوباره
          </button>
        </p>
      ) : null}
      {data ? (
        <>
          <section aria-label="خلاصه موجودی">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 dark:border-text-dark/15 dark:bg-text-dark/15 lg:grid-cols-4">
              {statistics.map(({ title, value }) => (
                <div key={title} className="bg-white p-5 dark:bg-charcoal lg:p-6">
                  <dt className="text-sm font-medium text-slate-600 dark:text-text-dark">
                    {title}
                  </dt>
                  <dd className="mt-3 text-3xl font-semibold tabular-nums">
                    {faDigits(String(value))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <section
              aria-labelledby="recent-changes-title"
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-text-dark/15 dark:bg-charcoal"
            >
              <h2 id="recent-changes-title" className="text-lg font-bold">
                آخرین تغییرات
              </h2>
              {data.recent_changes.length ? (
                <ul className="mt-4 divide-y divide-slate-200 dark:divide-text-dark/15">
                  {data.recent_changes.slice(0, 5).map((row) => (
                    <li key={row.id} className="space-y-1 py-3">
                      <p className="font-medium">{row.product_name}</p>
                      <p className="text-sm leading-7">
                        {actions[row.action] ?? 'تغییر محصول'}؛ {row.actor ?? 'سامانه'}
                      </p>
                      <time
                        dateTime={row.created_at}
                        className="text-xs text-slate-600 dark:text-text-dark"
                      >
                        {faDateTime(row.created_at)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-sm">هنوز تغییری ثبت نشده است.</p>
              )}
              <Link
                to="/products"
                className="focus-ring mt-3 inline-flex min-h-11 items-center rounded px-2 text-sm underline"
              >
                مشاهده محصولات
              </Link>
            </section>
            {data.bale_outbox ? (
              <section
                aria-label="وضعیت سیستم"
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-text-dark/15 dark:bg-charcoal"
              >
                <h2 className="text-lg font-bold">صف بله</h2>
                <dl className="mt-4 space-y-3">
                  {Object.entries(queueLabels).map(([key, label]) => (
                    <div key={key} className="flex justify-between gap-4 text-sm">
                      <dt>{label}</dt>
                      <dd className="tabular-nums">
                        {faDigits(String(data.bale_outbox?.[key] ?? 0))}
                      </dd>
                    </div>
                  ))}
                </dl>
                <Link
                  to="/bale-outbox"
                  className="focus-ring mt-4 inline-flex min-h-11 items-center rounded px-2 text-sm underline"
                >
                  مشاهده صف پیام‌ها
                </Link>
              </section>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  )
}
