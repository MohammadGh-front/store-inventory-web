import { DatabaseBackup, Download, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  backupError,
  backupReason,
  backupSize,
  backupStage,
  backupStatus,
  cloudStatus,
  downloadBackup,
  useBackups,
  useBackupSettings,
  useRetryUpload,
  useTriggerBackup,
  type BackupRow,
} from '../backups'
import { faDateTime, faDigits } from '../format'
import type { OperationInput } from '../developer'

const muted = 'text-sm leading-7 text-slate-600 dark:text-text-dark/80'

export function BackupsPage({
  onOperation,
  maintenanceEnabled = false,
}: {
  onOperation?: (input: OperationInput, target: string, description?: string) => void
  maintenanceEnabled?: boolean
}) {
  const query = useBackups()
  const settings = useBackupSettings()
  const trigger = useTriggerBackup()
  const retry = useRetryUpload()
  const [downloading, setDownloading] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const rows = [
    ...new Map(
      query.data?.pages.flatMap((page) => page.items).map((row) => [row.id, row]) ?? [],
    ).values(),
  ]
  const active = rows.find((row) => ['pending', 'processing', 'retry_wait'].includes(row.status))
  const current =
    active ??
    (trigger.data && !rows.some((row) => row.id === trigger.data.id) ? trigger.data : null)
  const blocking = rows.some((row) => ['pending', 'processing'].includes(row.status))
  const unavailable = settings.data?.available === false
  const issue = rows.some(
    (row) => row.status === 'failed' || row.s3_status === 'failed' || row.s3_error_code,
  )

  async function receive(row: BackupRow) {
    setDownloading(row.id)
    setDownloadError(null)
    try {
      await downloadBackup(row)
    } catch (error) {
      setDownloadError(backupError(error))
    } finally {
      setDownloading(null)
    }
  }

  return (
    <section>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold leading-tight lg:text-3xl">پشتیبان‌گیری</h1>
          <p className={`${muted} mt-2`}>نسخه‌های رمزگذاری‌شده پایگاه داده و تصاویر محصولات.</p>
        </div>
        <button
          type="button"
          className="primary-button w-auto"
          disabled={trigger.isPending || blocking || unavailable || !settings.data}
          aria-describedby={unavailable ? 'backup-unavailable' : undefined}
          onClick={() => trigger.mutate()}
        >
          <DatabaseBackup size={19} aria-hidden="true" />
          {trigger.isPending ? 'در حال ثبت درخواست…' : 'پشتیبان‌گیری اکنون'}
        </button>
      </header>

      {unavailable ? (
        <p
          id="backup-unavailable"
          role="note"
          className={`${muted} mt-4 rounded-xl bg-cream px-4 py-3 text-charcoal dark:bg-accent/10 dark:text-text-dark`}
        >
          پشتیبان‌گیری هنوز آماده نشده است. برای آماده‌سازی با توسعه‌دهنده تماس بگیرید.
        </p>
      ) : null}
      {settings.isError ? (
        <p role="alert" className="form-error mt-4">
          {backupError(settings.error)}{' '}
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => void settings.refetch()}
          >
            تلاش دوباره
          </button>
        </p>
      ) : null}
      {trigger.isError ? (
        <p role="alert" className="form-error mt-4">
          {backupError(trigger.error)}
        </p>
      ) : null}
      {downloadError ? (
        <p role="alert" className="form-error mt-4">
          {downloadError}
        </p>
      ) : null}
      {retry.isError ? (
        <p role="alert" className="form-error mt-4">
          {backupError(retry.error)}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-4 dark:border-text-dark/20">
        {current ? (
          <div role="status" className="flex min-w-0 items-center gap-3">
            <DatabaseBackup
              size={24}
              className="shrink-0 text-accent-strong dark:text-accent"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold">{backupStage(current)}</p>
              <p className={`${muted} tabular-nums`}>
                تلاش {faDigits(String(current.attempts))} از{' '}
                {current.trigger === 'manual' ? '۱' : '۳'}
                {current.next_attempt_at
                  ? `؛ تلاش بعدی ${faDateTime(current.next_attempt_at)}`
                  : ''}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <ShieldCheck
              size={24}
              aria-hidden="true"
              className="text-slate-500 dark:text-text-dark/70"
            />
            <p className={muted}>
              {settings.data
                ? `هر روز ساعت ${faDigits(settings.data.config.time)}؛ نگه‌داری ${faDigits(String(settings.data.config.retention_days))} روز`
                : 'وضعیت زمان‌بندی در حال دریافت است…'}
            </p>
          </div>
        )}
        <Link
          to="/developer/settings"
          className="focus-ring inline-flex min-h-11 items-center rounded px-2 text-sm font-medium underline"
        >
          تنظیمات پشتیبان
        </Link>
      </div>

      {issue ? (
        <p role="alert" className="form-error mt-4">
          برخی نسخه‌ها یا ارسال‌های ابری به بررسی نیاز دارند. دلیل خطا در فهرست آمده است.
        </p>
      ) : null}
      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">تاریخچه پشتیبان‌ها</h2>
        <button
          type="button"
          aria-label="تازه‌سازی پشتیبان‌ها"
          disabled={query.isFetching}
          className="secondary-button w-auto"
          onClick={() => void query.refetch()}
        >
          <RefreshCw size={18} aria-hidden="true" />
          تازه‌سازی
        </button>
      </div>
      {query.isError ? (
        <p role="alert" className="form-error mt-4">
          {query.data
            ? 'تازه‌سازی انجام نشد؛ اطلاعات زیر ممکن است قدیمی باشد.'
            : 'فهرست پشتیبان‌ها بارگذاری نشد.'}{' '}
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="min-h-11 font-bold underline"
          >
            تلاش دوباره
          </button>
        </p>
      ) : null}
      {query.isPending ? (
        <div className="mt-4">
          <p role="status" className="sr-only">
            در حال بارگذاری پشتیبان‌ها…
          </p>
          <div aria-hidden="true" className="space-y-3">
            {[1, 2, 3].map((id) => (
              <div
                key={id}
                className="h-28 animate-pulse rounded-xl bg-slate-200 motion-reduce:animate-none dark:bg-text-dark/10"
              />
            ))}
          </div>
        </div>
      ) : !query.isError && !rows.length ? (
        <div className="mt-4 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-text-dark/15 dark:bg-charcoal">
          <DatabaseBackup size={36} aria-hidden="true" className="mb-4 text-slate-400" />
          <p className="font-medium">هنوز پشتیبانی تهیه نشده است.</p>
          <p className={`${muted} mt-2`}>
            {unavailable
              ? 'پس از آماده‌سازی، نسخه‌های پشتیبان اینجا نمایش داده می‌شوند.'
              : 'برای تهیه نخستین نسخه، پشتیبان‌گیری اکنون را بزنید.'}
          </p>
        </div>
      ) : rows.length ? (
        <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-text-dark/15 dark:border-text-dark/15 dark:bg-charcoal">
          {rows.map((row) => (
            <li
              key={row.id}
              className="grid gap-4 p-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-bold tabular-nums">{faDateTime(row.created_at)}</h3>
                <p className={`${muted} mt-1`}>
                  {row.trigger === 'manual' ? 'درخواست دستی' : 'زمان‌بندی روزانه'} ·{' '}
                  {backupStatus[row.status]}
                </p>
                {row.error_code ? (
                  <p className="mt-2 text-sm leading-6 text-red-700 dark:text-red-300">
                    {backupReason(row.error_code)}
                  </p>
                ) : null}
                {row.filename && row.status === 'succeeded' ? (
                  <details className="mt-1">
                    <summary className="focus-ring flex min-h-11 cursor-pointer items-center rounded text-sm underline">
                      مشخصات فایل
                    </summary>
                    <p dir="ltr" className="break-all text-left text-xs leading-6">
                      {row.filename}
                      <br />
                      SHA-256: {row.sha256}
                    </p>
                  </details>
                ) : null}
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex items-baseline gap-2">
                  <dt className="text-slate-500 dark:text-text-dark/70">حجم فایل</dt>
                  <dd className="tabular-nums">{backupSize(row.size)}</dd>
                </div>
                <div className="flex items-baseline gap-2">
                  <dt className="text-slate-500 dark:text-text-dark/70">فضای ابری</dt>
                  <dd>{cloudStatus[row.s3_status]}</dd>
                </div>
                {row.s3_error_code ? (
                  <div>
                    <dt className="sr-only">خطای فضای ابری</dt>
                    <dd className="text-sm leading-6 text-red-700 dark:text-red-300">
                      {backupReason(row.s3_error_code)}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <div className="flex flex-wrap items-start gap-2 md:flex-col">
                {row.status === 'succeeded' && row.local_available !== false ? (
                  <button
                    type="button"
                    className="secondary-button w-auto"
                    disabled={downloading !== null}
                    onClick={() => void receive(row)}
                    aria-label={`دریافت فایل ${faDateTime(row.created_at)}`}
                  >
                    <Download size={18} aria-hidden="true" />
                    {downloading === row.id ? 'در حال آماده‌سازی…' : 'دریافت فایل'}
                  </button>
                ) : null}
                {onOperation && row.status === 'succeeded' && row.local_available !== false ? (
                  <button
                    type="button"
                    className="secondary-button w-auto"
                    disabled={!maintenanceEnabled}
                    onClick={() =>
                      onOperation(
                        { action: 'restore', source: 'local', backup_id: row.id },
                        row.filename ?? row.id,
                        'این عملیات اطلاعات و حساب‌های فعلی را جایگزین می‌کند. ابتدا نسخهٔ ایمنی تهیه و فایل بررسی می‌شود؛ ممکن است پس از بازیابی نیاز به ورود دوباره باشد.',
                      )
                    }
                  >
                    بازیابی محلی
                  </button>
                ) : null}
                {onOperation &&
                !['pending', 'processing', 'retry_wait'].includes(row.status) &&
                !['pending', 'processing'].includes(row.s3_status) &&
                (row.status !== 'deleted' || row.s3_status === 'delete_pending') ? (
                  <button
                    type="button"
                    className="secondary-button w-auto"
                    disabled={!maintenanceEnabled}
                    onClick={() =>
                      onOperation(
                        { action: 'delete-backup', backup_id: row.id },
                        row.filename ?? row.id,
                        'فایل رمزگذاری‌شدهٔ محلی و نسخهٔ S3 متناظر حذف می‌شوند. اگر حذف S3 ناموفق باشد، خطا ثبت و حذف دوباره پیگیری می‌شود.',
                      )
                    }
                  >
                    {row.s3_status === 'delete_pending' ? 'تلاش دوباره حذف S3' : 'حذف پشتیبان'}
                  </button>
                ) : null}
                {row.status === 'succeeded' && row.s3_status === 'failed' ? (
                  <button
                    type="button"
                    className="secondary-button w-auto"
                    disabled={retry.isPending}
                    onClick={() => retry.mutate(row.id)}
                  >
                    <RotateCcw size={18} aria-hidden="true" />
                    تلاش دوباره ارسال
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {query.hasNextPage ? (
        <button
          type="button"
          className="secondary-button mt-4"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'در حال بارگذاری…' : 'نمایش بیشتر'}
        </button>
      ) : null}
      <p className={`${muted} mt-5`}>
        فایل‌ها رمزگذاری‌شده‌اند. بازیابی فقط توسط توسعه‌دهنده انجام می‌شود؛ نسخه‌های قدیمی طبق مدت
        نگه‌داری خودکار پاک می‌شوند.
      </p>
    </section>
  )
}
