import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Pencil } from 'lucide-react'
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
  created: 'ثبت',
  updated: 'ویرایش',
  deleted: 'حذف',
  restored: 'بازیابی',
}
const queueLabels: Record<string, string> = {
  pending: 'در انتظار ارسال',
  processing: 'در حال ارسال',
  sent: 'ارسال‌شده',
  failed: 'ناموفق',
  ignored: 'نادیده‌گرفته‌شده',
}
const queueDots: Record<string, string> = {
  pending: 'bg-slate-400',
  processing: 'bg-blue-400',
  sent: 'bg-emerald-400',
  failed: 'bg-rose-400',
  ignored: 'bg-teal-400',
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
        { title: 'کل محصولات', value: data.total_products, dot: 'bg-slate-400' },
        ...(data.incomplete_products === undefined
          ? []
          : [{ title: 'محصولات ناقص', value: data.incomplete_products, dot: 'bg-accent' }]),
        { title: 'تغییرات امروز', value: data.changes_today, dot: 'bg-emerald-500' },
      ]
    : []
  return (
    <div className="space-y-4 lg:space-y-8">
      <div>
        <h1 className="sr-only font-bold lg:not-sr-only lg:text-3xl">داشبورد</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-text-dark lg:mt-2">
          <p className="text-xs leading-6 sm:text-sm">نمای کلی موجودی و فعالیت‌های فروشگاه</p>
          {query.dataUpdatedAt ? (
            <time
              dateTime={new Date(query.dataUpdatedAt).toISOString()}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] tabular-nums dark:bg-text-dark/10"
            >
              به‌روزرسانی:{' '}
              {new Intl.DateTimeFormat('fa-IR', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }).format(query.dataUpdatedAt)}
            </time>
          ) : null}
        </div>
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
            <dl
              className={`grid ${statistics.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-2 lg:gap-3`}
            >
              {statistics.map(({ title, value, dot }) => (
                <div
                  key={title}
                  className="flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 dark:border-text-dark/15 dark:bg-charcoal lg:p-5"
                >
                  <dt className="order-2 flex min-w-0 items-center justify-center gap-1 text-center text-[10px] font-medium leading-4 text-slate-600 dark:text-text-dark min-[360px]:text-[11px] lg:text-sm">
                    <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
                    <span className="whitespace-normal">{title}</span>
                  </dt>
                  <dd className="order-1 shrink-0 text-center text-2xl font-extrabold tabular-nums leading-7 text-charcoal dark:text-slate-50 lg:text-3xl lg:leading-9">
                    {faDigits(String(value))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
            <section
              aria-labelledby="recent-changes-title"
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-text-dark/15 dark:bg-charcoal lg:p-5"
            >
              <div className="flex items-center gap-2">
                <h2 id="recent-changes-title" className="text-base font-bold lg:text-lg">
                  آخرین تغییرات
                </h2>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-text-dark/10">
                  {faDigits(String(data.recent_changes.slice(0, 5).length))} مورد
                </span>
              </div>
              {data.recent_changes.length ? (
                <ul className="mt-2 divide-y divide-slate-200 dark:divide-text-dark/15">
                  {data.recent_changes.slice(0, 5).map((row) => (
                    <li key={row.id} className="space-y-1 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-[13px] font-bold leading-5">
                          {row.product_name}
                        </p>
                        <p className="inline-flex min-w-0 max-w-[48%] shrink-0 items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-800 dark:bg-accent/15 dark:text-accent">
                          <Pencil size={12} aria-hidden="true" className="shrink-0" />
                          <span dir="rtl" className="shrink-0 whitespace-nowrap">
                            {actions[row.action] ?? 'تغییر محصول'}:
                          </span>
                          <bdi dir="auto" className="min-w-0 truncate">
                            {row.actor ?? 'سامانه'}
                          </bdi>
                        </p>
                      </div>
                      <time
                        dateTime={row.created_at}
                        className="block text-xs leading-6 text-slate-600 dark:text-text-dark"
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
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-text-dark/15 dark:bg-charcoal lg:p-5"
              >
                <h2 className="text-base font-bold lg:text-lg">وضعیت صف بله</h2>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                  {Object.entries(queueLabels).map(([key, label]) => (
                    <div
                      key={key}
                      className="flex min-w-0 items-center justify-between gap-1 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] dark:bg-text-dark/5 lg:text-sm"
                    >
                      <dt className="flex min-w-0 items-center gap-1">
                        <span
                          aria-hidden="true"
                          className={`size-2 shrink-0 rounded-full ${queueDots[key]}`}
                        />
                        <span className="min-w-0 break-words">{label}</span>
                      </dt>
                      <dd className="shrink-0 font-bold tabular-nums">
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
