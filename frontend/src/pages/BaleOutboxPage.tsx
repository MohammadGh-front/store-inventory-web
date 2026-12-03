import { MailWarning, RefreshCw, RotateCcw, Trash2 } from 'lucide-react'
import { useOutbox, useDeleteOutbox, useRetryOutbox, type OutboxRow } from '../bale'
import { faDateTime } from '../format'

const panel =
  'mt-6 rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal'

const statusLabels: Record<OutboxRow['status'], string> = {
  pending: 'در صف',
  processing: 'در حال ارسال',
  sent: 'ارسال‌شده',
  failed: 'ناموفق',
  ignored: 'نادیده‌گرفته‌شده',
}

const statusBadge: Record<OutboxRow['status'], string> = {
  pending: 'bg-cream text-charcoal dark:bg-accent/15 dark:text-accent',
  processing: 'bg-cream text-charcoal dark:bg-accent/15 dark:text-accent',
  sent: 'bg-success/10 text-success',
  failed: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  ignored: 'bg-slate-100 text-slate-600 dark:bg-text-dark/10 dark:text-text-dark',
}

/** Admin only: the Bale notification queue (README §9), reachable from Settings. */
export function BaleOutboxPage() {
  const query = useOutbox()
  const retry = useRetryOutbox()
  const remove = useDeleteOutbox()
  const rows = query.data ?? []

  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold leading-tight lg:text-3xl">صف پیام‌های بله</h1>
          <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-text-dark">
            آخرین {rows.length ? rows.length.toLocaleString('fa-IR') : ''} پیام، جدیدترین اول.
          </p>
        </div>
        <button
          type="button"
          aria-label="تازه‌سازی فهرست"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
          className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 hover:bg-charcoal/10 disabled:opacity-60 dark:border-text-dark/25 dark:hover:bg-text-dark/10"
        >
          <RefreshCw
            size={20}
            aria-hidden="true"
            className={query.isFetching ? 'animate-spin motion-reduce:animate-none' : undefined}
          />
        </button>
      </div>

      {query.isPending ? (
        <p role="status" className="sr-only">
          در حال بارگذاری صف…
        </p>
      ) : query.isError ? (
        <div role="alert" className="form-error mt-6 flex flex-wrap items-center gap-3">
          <span>صف پیام‌ها بارگذاری نشد.</span>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="font-bold underline"
          >
            تلاش دوباره
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className={`${panel} flex min-h-64 flex-col items-center justify-center px-6 py-10`}>
          <MailWarning
            size={36}
            className="mb-4 text-accent-strong dark:text-accent"
            aria-hidden="true"
          />
          <p className="text-sm leading-7 text-slate-600 dark:text-text-dark">
            صف پیام‌های بله خالی است.
          </p>
        </div>
      ) : (
        <ul className={`${panel} divide-y divide-slate-200 dark:divide-text-dark/15`}>
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${statusBadge[row.status]}`}
                  >
                    {statusLabels[row.status]}
                  </span>
                  {row.retry_count > 0 ? (
                    <span className="text-xs text-slate-500 dark:text-text-dark/70">
                      تلاش {row.retry_count.toLocaleString('fa-IR')} بار
                    </span>
                  ) : null}
                  <span className="text-xs text-slate-500 dark:text-text-dark/70">
                    {faDateTime(row.created_at)}
                  </span>
                </div>
                <pre className="mt-2 whitespace-pre-wrap text-sm leading-6" dir="rtl">
                  {row.text}
                </pre>
              </div>
              {row.status === 'failed' ? (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    aria-label="تلاش دوباره"
                    disabled={retry.isPending}
                    onClick={() => retry.mutate(row.id)}
                    className="focus-ring flex size-11 items-center justify-center rounded-xl border border-slate-300 hover:bg-charcoal/10 disabled:opacity-60 dark:border-text-dark/25 dark:hover:bg-text-dark/10"
                  >
                    <RotateCcw size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="حذف پیام"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(row.id)}
                    className="focus-ring flex size-11 items-center justify-center rounded-xl border border-slate-300 text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-text-dark/25 dark:text-red-400 dark:hover:bg-red-900/20"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
