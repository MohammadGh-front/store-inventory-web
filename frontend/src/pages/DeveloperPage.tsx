import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { api } from '../api'
import { roleLabels, type User } from '../auth-context'
import { backupSize } from '../backups'
import { BackupSettingsSection } from '../components/BackupSettingsSection'
import { DeveloperConfirmation, type ConfirmationTask } from '../components/DeveloperConfirmation'
import {
  developerError,
  developerGet,
  developerReason,
  jobLabels,
  operationLabels,
  startOperation,
  type Job,
  type OffsiteBackup,
  type OperationInput,
  type SafetyBackup,
  type SystemStatus,
  type Versions,
} from '../developer'
import { faDateTime, faDigits } from '../format'
import { BackupsPage } from './BackupsPage'
import { PlaceholderPage } from './PlaceholderPage'

const tabs = [
  ['', 'وضعیت سرور'],
  ['/maintenance', 'عملیات و انتشار'],
  ['/backups', 'پشتیبان‌ها'],
  ['/settings', 'زمان‌بندی و S3'],
  ['/recovery', 'بازیابی محصولات'],
  ['/security', 'رویدادهای امنیتی'],
  ['/accounts', 'حساب‌ها'],
  ['/alerts', 'هشدارهای بله'],
] as const
const panel =
  'space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-text-dark/15 dark:bg-charcoal'
type Ask = (input: OperationInput, target: string, description?: string) => void
const destructiveNote =
  'عملیات ثبت و در تاریخچه نگهداری می‌شود. در زمان اجرا ممکن است برنامه موقتاً در دسترس نباشد.'
const restoreNote =
  'این بازیابی اطلاعات و حساب‌های فعلی را جایگزین می‌کند. ابتدا پشتیبان ایمنی از وضعیت فعلی تهیه می‌شود. ممکن است پس از بازیابی نیاز به ورود دوباره یا بازیابی حساب توسط مالک سرور باشد.'

function QueryNotice({
  pending,
  error,
  retry,
}: {
  pending: boolean
  error: unknown
  retry: () => void
}) {
  if (pending)
    return (
      <p role="status" className="py-4 text-sm">
        در حال دریافت اطلاعات…
      </p>
    )
  if (error)
    return (
      <p role="alert" className="form-error">
        {developerError(error)}{' '}
        <button type="button" className="min-h-11 underline" onClick={retry}>
          تلاش دوباره
        </button>
      </p>
    )
  return null
}
function SystemOverview({ system }: { system: SystemStatus }) {
  const metrics = [
    ['پردازنده', `${faDigits(String(system.cpu_percent))}٪`],
    [
      'حافظه',
      `${backupSize(system.memory_used ?? null)} / ${backupSize(system.memory_total ?? null)}`,
    ],
    ['دیسک', `${backupSize(system.disk_used ?? null)} / ${backupSize(system.disk_total ?? null)}`],
    ['زمان روشن بودن', `${faDigits(String(Math.floor((system.uptime_seconds ?? 0) / 3600)))} ساعت`],
  ]
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div key={label} className={panel}>
            <dt className="text-sm">{label}</dt>
            <dd className="break-words text-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <section className={panel}>
        <h2 className="text-lg font-bold">سرویس‌ها</h2>
        <p className="text-sm leading-7">رابط کاربری توسط Nginx ارائه می‌شود.</p>
        <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
          {system.containers?.map((row) => (
            <li key={row.service} className="flex flex-wrap justify-between gap-3 py-3">
              <span dir="ltr">{row.service}</span>
              <span>
                {row.state}
                {row.health ? ` / ${row.health}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-bold">نسخه و گواهی HTTPS</h2>
        <p className="break-all text-sm">
          نسخهٔ فعلی: <bdi>{system.current_commit}</bdi>
        </p>
        <p className="text-sm">
          پایان اعتبار گواهی:{' '}
          {system.ssl_expires
            ? faDateTime(system.ssl_expires)
            : 'تاریخ گواهی دریافت نشد؛ سرویس گواهی را بررسی کنید.'}
        </p>
      </section>
    </div>
  )
}
function Maintenance({ system, ask }: { system: SystemStatus; ask: Ask }) {
  const [service, setService] = useState('backend')
  const [logService, setLogService] = useState('backend')
  const [target, setTarget] = useState('')
  const versions = useQuery({
    queryKey: ['developer', 'versions'],
    queryFn: () => developerGet<Versions>('versions'),
    enabled: Boolean(system.deploy_available),
  })
  const jobs = useQuery({
    queryKey: ['developer', 'operations'],
    queryFn: () => developerGet<{ items: Job[] }>('operations'),
    refetchInterval: 3000,
  })
  const logs = useQuery({
    queryKey: ['developer', 'logs', logService],
    queryFn: () => developerGet<{ text: string }>(`logs?service=${logService}`),
    enabled: false,
  })
  const disabled = Boolean(
    system.maintenance_active ||
    system.maintenance_blocked ||
    jobs.data?.items.some((job) => ['queued', 'running'].includes(job.status)),
  )
  const selected = versions.data?.items.find((item) => item.commit === target)
  const latest = versions.data?.items[0]
  const current = system.current_commit ?? versions.data?.current_commit ?? ''
  const services = [
    ['backend', 'بک‌اند'],
    ['frontend', 'رابط کاربری'],
    ['database', 'پایگاه داده'],
    ['nginx', 'Nginx'],
  ]
  return (
    <div className="space-y-6">
      <section className={panel}>
        <h2 className="text-lg font-bold">نگهداری سرویس‌ها</h2>
        <label htmlFor="restart-service" className="field-label">
          سرویس
        </label>
        <select
          id="restart-service"
          value={service}
          onChange={(event) => setService(event.target.value)}
          className="field-input"
        >
          {services.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="secondary-button w-auto"
            disabled={disabled}
            onClick={() => ask({ action: 'restart', service }, service)}
          >
            راه‌اندازی دوباره
          </button>
          <button
            type="button"
            className="secondary-button w-auto"
            disabled={disabled}
            onClick={() =>
              ask(
                { action: 'migrate' },
                'alembic upgrade head',
                'مهاجرت‌های نسخهٔ فعلی اجرا می‌شوند. برنامه تا پایان مهاجرت متوقف می‌ماند.',
              )
            }
          >
            اجرای مهاجرت‌ها
          </button>
        </div>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-bold">انتشار و بازگشت نسخه</h2>
        <p className="text-sm leading-7">
          فقط نسخه‌های main با CI موفق قابل انتخاب‌اند. پیش از هر انتشار یا بازگشت، پشتیبان ایمنی
          تهیه می‌شود. بازگشت ناسازگار با پایگاه داده رد می‌شود و به بازیابی تأییدشده نیاز دارد.
        </p>
        <p className="break-all text-sm">
          نسخهٔ فعلی: <bdi>{current}</bdi>
        </p>
        {!system.deploy_available || versions.data?.available === false ? (
          <p role="note" className="text-sm">
            انتشار از پنل هنوز توسط مالک سرور فعال نشده است.
          </p>
        ) : (
          <>
            <QueryNotice
              pending={versions.isPending}
              error={versions.error}
              retry={() => void versions.refetch()}
            />
            <button
              type="button"
              className="secondary-button w-auto"
              disabled={versions.isFetching}
              onClick={() => void versions.refetch()}
            >
              تازه‌سازی نسخه‌ها
            </button>
            {latest ? (
              <>
                <p className="break-all text-sm">
                  آخرین نسخهٔ تأییدشده: <bdi>{latest.commit}</bdi>؛ {latest.title}
                </p>
                <button
                  type="button"
                  disabled={disabled || latest.commit === current}
                  className="primary-button w-auto"
                  onClick={() =>
                    ask(
                      { action: 'deploy', version: latest.commit },
                      `فعلی: ${current}\nهدف: ${latest.commit}`,
                      destructiveNote,
                    )
                  }
                >
                  انتشار آخرین نسخهٔ تأییدشده
                </button>
              </>
            ) : versions.data ? (
              <p className="text-sm">نسخهٔ واجد شرایطی یافت نشد.</p>
            ) : null}
            <label htmlFor="release-target" className="field-label">
              نسخهٔ پیشین تأییدشده
            </label>
            <select
              id="release-target"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              className="field-input"
            >
              <option value="">یک نسخه انتخاب کنید</option>
              {versions.data?.items
                .filter((item) => item.commit !== current)
                .map((item) => (
                  <option key={item.commit} value={item.commit}>
                    {item.commit.slice(0, 12)}؛ {item.title}
                  </option>
                ))}
            </select>
            <button
              type="button"
              className="secondary-button w-auto"
              disabled={disabled || !selected}
              onClick={() =>
                selected &&
                ask(
                  { action: 'rollback', version: selected.commit },
                  `فعلی: ${current}\nهدف: ${selected.commit}`,
                  destructiveNote,
                )
              }
            >
              بازگشت به نسخهٔ انتخاب‌شده
            </button>
          </>
        )}
      </section>
      <section className={panel}>
        <h2 className="text-lg font-bold">تاریخچه عملیات</h2>
        <QueryNotice
          pending={jobs.isPending}
          error={jobs.error}
          retry={() => void jobs.refetch()}
        />
        {jobs.data?.items.length === 0 ? <p className="text-sm">عملیاتی ثبت نشده است.</p> : null}
        <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
          {jobs.data?.items.map((job) => (
            <li key={job.id} className="space-y-2 py-4 text-sm">
              <p className="font-bold">
                {operationLabels[job.request.action]}؛ {jobLabels[job.status] ?? job.status}
              </p>
              <p>
                {job.request.actor}؛ {faDateTime(job.created_at)}
              </p>
              <p dir="ltr" className="break-all text-left text-xs">
                {job.id} / {job.stage}
              </p>
              {job.error_code ? (
                <p role="alert" className="form-error">
                  {developerReason(job.error_code)}
                </p>
              ) : null}
              {job.result?.healthy === false ? (
                <p role="alert" className="form-error">
                  بررسی سلامت ناموفق بود. وضعیت سرویس‌ها را بررسی کنید و در صورت سازگاری به نسخهٔ
                  قبلی بازگردید.
                </p>
              ) : null}
              {job.result?.local === 'failed' ? (
                <p role="alert" className="form-error">
                  حذف محلی انجام نشد؛ نسخهٔ S3 حذف نشده است.
                </p>
              ) : null}
              {job.result?.s3 === 'failed_retry_pending' ? (
                <p role="alert" className="form-error">
                  فایل محلی حذف شد؛ حذف S3 ناموفق است و در صف تلاش دوباره قرار دارد. وضعیت را در
                  فهرست پشتیبان‌ها بررسی کنید.
                </p>
              ) : null}
              {job.previous_commit ? (
                <p className="break-all">
                  نسخهٔ پیشین: <bdi>{job.previous_commit}</bdi>
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-bold">گزارش اخیر سرویس</h2>
        <label htmlFor="logs-service" className="field-label">
          سرویس گزارش
        </label>
        <select
          id="logs-service"
          className="field-input"
          value={logService}
          onChange={(event) => setLogService(event.target.value)}
        >
          {services.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="secondary-button w-auto"
          disabled={logs.isFetching}
          onClick={() => void logs.refetch()}
        >
          دریافت گزارش
        </button>
        {logs.error ? (
          <p role="alert" className="form-error">
            {developerError(logs.error)}
          </p>
        ) : null}
        {logs.data ? (
          <textarea
            readOnly
            rows={12}
            wrap="off"
            spellCheck={false}
            dir="ltr"
            aria-label="گزارش سرویس"
            className="focus-ring max-h-96 w-full overflow-auto rounded-lg bg-charcoal-deep p-4 text-left text-xs leading-6 text-text-dark"
            value={logs.data.text || 'گزارشی موجود نیست.'}
          />
        ) : null}
      </section>
    </div>
  )
}
function Recovery({ askConfirmation }: { askConfirmation: (task: ConfirmationTask) => void }) {
  const query = useInfiniteQuery({
    queryKey: ['developer', 'deleted-products'],
    queryFn: ({ pageParam }) =>
      developerGet<{
        items: { id: number; name: string; deleted_at: string }[]
        next_offset: number | null
      }>(`deleted-products?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset,
  })
  return (
    <section className={panel}>
      <h2 className="text-lg font-bold">محصولات حذف‌شده</h2>
      <QueryNotice
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
        {query.data?.pages
          .flatMap((page) => page.items)
          .map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
              <div>
                <p>{row.name}</p>
                <p className="mt-1 text-xs">{faDateTime(row.deleted_at)}</p>
              </div>
              <button
                type="button"
                className="secondary-button w-auto"
                onClick={() =>
                  askConfirmation({
                    title: 'بازیابی محصول',
                    successMessage: 'محصول با موفقیت بازیابی شد.',
                    target: `${row.name} / ${row.id}`,
                    description:
                      'محصول دوباره در موجودی نمایش داده می‌شود. نام و کد باید با محصولات فعال سازگار باشند.',
                    submit: (confirmation) =>
                      api.post(`/developer/deleted-products/${row.id}/restore`, confirmation),
                  })
                }
              >
                بازیابی محصول
              </button>
            </li>
          ))}
      </ul>
      {query.data?.pages[0]?.items.length === 0 ? (
        <p className="text-sm">محصول حذف‌شده‌ای موجود نیست.</p>
      ) : null}
      {query.hasNextPage ? (
        <button
          type="button"
          className="secondary-button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          نمایش بیشتر
        </button>
      ) : null}
    </section>
  )
}
function SecurityEvents() {
  const query = useInfiniteQuery({
    queryKey: ['developer', 'security-events'],
    queryFn: ({ pageParam }) =>
      developerGet<{
        items: {
          id: number
          event_type: string
          username: string
          source: string
          created_at: string
          details: Record<string, unknown>
        }[]
        next_offset: number | null
      }>(`security-events?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset,
  })
  return (
    <section className={panel}>
      <h2 className="text-lg font-bold">رویدادهای امنیتی</h2>
      <QueryNotice
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
        {query.data?.pages
          .flatMap((page) => page.items)
          .map((row) => (
            <li key={row.id} className="space-y-2 py-4 text-sm">
              <p className="break-all font-bold">
                <bdi>{row.event_type}</bdi>
              </p>
              <p>
                {row.username || 'بدون حساب'}؛ {faDateTime(row.created_at)}
              </p>
              <p dir="ltr" className="break-all text-left">
                {row.source}
              </p>
              {Object.keys(row.details).length ? (
                <pre
                  dir="ltr"
                  className="whitespace-pre-wrap break-all text-left text-xs leading-6"
                >
                  {JSON.stringify(row.details, null, 2)}
                </pre>
              ) : null}
            </li>
          ))}
      </ul>
      {query.data?.pages[0]?.items.length === 0 ? <p>رویدادی موجود نیست.</p> : null}
      {query.hasNextPage ? (
        <button
          type="button"
          className="secondary-button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          نمایش بیشتر
        </button>
      ) : null}
    </section>
  )
}
function Accounts() {
  const query = useQuery({
    queryKey: ['developer', 'users'],
    queryFn: () =>
      developerGet<
        (User & { id: number; is_active: boolean; devices: number; locked_until: string | null })[]
      >('users'),
  })
  return (
    <section className={panel}>
      <h2 className="text-lg font-bold">حساب‌ها و نقش‌ها</h2>
      <p className="text-sm leading-7">
        نمای بررسی حساب‌ها. تخصیص نقش و مدیریت حساب با ابزار مالک سرور انجام می‌شود.
      </p>
      <QueryNotice
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
        {query.data?.map((row) => (
          <li key={row.id} className="space-y-2 py-3 text-sm">
            <p className="font-bold">
              {row.display_name} <bdi>({row.username})</bdi>
            </p>
            <p>
              {roleLabels[row.role]}؛ {row.is_active ? 'فعال' : 'غیرفعال'}؛ نشست‌های فعال:{' '}
              {faDigits(String(row.devices))}
            </p>
            {row.must_change_password ? <p>تغییر رمز در ورود بعدی الزامی است.</p> : null}
            {row.locked_until ? <p>قفل تا {faDateTime(row.locked_until)}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
function SystemAlerts() {
  const query = useQuery({
    queryKey: ['developer', 'system-outbox'],
    queryFn: () =>
      developerGet<
        {
          id: string
          status: string
          event_type: string
          text: string
          error_code?: string
          created_at: string
        }[]
      >('system-outbox'),
    refetchInterval: 10000,
  })
  return (
    <section className={panel}>
      <h2 className="text-lg font-bold">هشدارهای سیستمی بله</h2>
      <QueryNotice
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
        {query.data?.map((row) => (
          <li key={row.id} className="space-y-2 py-3 text-sm">
            <p>
              <bdi>{row.event_type}</bdi>؛ <bdi>{row.status}</bdi>
            </p>
            <p>{faDateTime(row.created_at)}</p>
            <p className="whitespace-pre-wrap break-words leading-7">{row.text}</p>
            {row.error_code ? (
              <p className="form-error">
                ارسال ناموفق: <bdi>{row.error_code}</bdi>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {query.data?.length === 0 ? <p className="text-sm">هشدار سیستمی موجود نیست.</p> : null}
    </section>
  )
}
function RecoveryBackups({ ask, enabled }: { ask: Ask; enabled: boolean }) {
  const safety = useQuery({
    queryKey: ['developer', 'safety-backups'],
    queryFn: () => developerGet<SafetyBackup[]>('safety-backups'),
    refetchInterval: 10000,
  })
  const cloud = useInfiniteQuery({
    queryKey: ['developer', 's3-backups'],
    queryFn: ({ pageParam }) =>
      developerGet<{ available: boolean; items: OffsiteBackup[]; next_cursor?: string }>(
        `s3-backups${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor,
  })
  return (
    <div className="mt-6 space-y-6">
      <section className={panel}>
        <h2 className="text-lg font-bold">پشتیبان‌های S3</h2>
        <p className="text-sm leading-7">
          نسخه‌های فقط موجود در فضای ابری نیز قابل بازیابی‌اند. دریافت، بررسی رمز و اعتبارسنجی پیش
          از توقف برنامه انجام می‌شود.
        </p>
        <QueryNotice
          pending={cloud.isPending}
          error={cloud.error}
          retry={() => void cloud.refetch()}
        />
        {cloud.data?.pages[0]?.available === false ? (
          <p role="note" className="text-sm">
            S3 پیکربندی نشده است؛ بازیابی ابری غیرفعال است.
          </p>
        ) : null}
        <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
          {cloud.data?.pages
            .flatMap((page) => page.items)
            .map((row) => (
              <li key={row.object_key} className="space-y-3 py-4">
                <p dir="ltr" className="break-all text-left text-xs leading-6">
                  {row.object_key}
                </p>
                <p className="text-sm">
                  {backupSize(row.size)}؛ {faDateTime(row.modified_at)}
                </p>
                <button
                  type="button"
                  className="secondary-button w-auto"
                  disabled={!enabled}
                  onClick={() =>
                    ask(
                      { action: 'restore', source: 's3', object_key: row.object_key },
                      `S3: ${row.object_key}`,
                      restoreNote,
                    )
                  }
                >
                  بازیابی از S3
                </button>
              </li>
            ))}
        </ul>
        {cloud.data?.pages[0]?.available && !cloud.data.pages[0].items.length ? (
          <p className="text-sm">نسخه‌ای در این بخش از فضای ابری یافت نشد.</p>
        ) : null}
        {cloud.hasNextPage ? (
          <button
            type="button"
            className="secondary-button"
            disabled={cloud.isFetchingNextPage}
            onClick={() => void cloud.fetchNextPage()}
          >
            نمایش بیشتر
          </button>
        ) : null}
        <button
          type="button"
          className="secondary-button w-auto"
          disabled={cloud.isFetching}
          onClick={() => void cloud.refetch()}
        >
          تازه‌سازی S3
        </button>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-bold">پشتیبان‌های ایمنی محافظت‌شده</h2>
        <p className="text-sm leading-7">
          این نسخه‌ها تا تأیید پایداری و پایان حداقل زمان نگه‌داری محافظت می‌شوند. حذف مستقیم ممکن
          نیست.
        </p>
        <QueryNotice
          pending={safety.isPending}
          error={safety.error}
          retry={() => void safety.refetch()}
        />
        <ul className="divide-y divide-slate-200 dark:divide-text-dark/15">
          {safety.data?.map((row) => (
            <li key={row.id} className="space-y-3 py-4 text-sm">
              <p dir="ltr" className="break-all text-left">
                {row.safety_filename || row.id}
              </p>
              <p>
                {faDateTime(row.created_at)}؛ {jobLabels[row.status] ?? row.status}؛{' '}
                {row.pruned
                  ? 'فایل طبق نگه‌داری پاک شده'
                  : row.stable
                    ? 'پایداری تأیید شده؛ در انتظار پایان نگه‌داری'
                    : 'محافظت‌شده'}
              </p>
              <div className="flex flex-wrap gap-3">
                {!row.pruned && row.safety_filename ? (
                  <button
                    type="button"
                    disabled={!enabled}
                    className="secondary-button w-auto"
                    onClick={() =>
                      ask(
                        { action: 'restore', source: 'safety', backup_id: row.id },
                        row.safety_filename ?? row.id,
                        restoreNote,
                      )
                    }
                  >
                    بازیابی نسخهٔ ایمنی
                  </button>
                ) : null}
                {!row.stable && row.status === 'succeeded' ? (
                  <button
                    type="button"
                    disabled={!enabled}
                    className="secondary-button w-auto"
                    onClick={() =>
                      ask(
                        { action: 'confirm-stable', safety_id: row.id },
                        row.safety_filename ?? row.id,
                        'با تأیید پایداری، محافظت این نسخه پس از پایان زمان نگه‌داری برداشته می‌شود.',
                      )
                    }
                  >
                    تأیید پایداری
                  </button>
                ) : null}
                {row.status === 'failed' && !row.resolved ? (
                  <button
                    type="button"
                    disabled={!enabled}
                    className="secondary-button w-auto"
                    onClick={() =>
                      ask(
                        { action: 'resolve-failure', safety_id: row.id },
                        row.id,
                        'فقط پس از بررسی و رفع واقعی خرابی ادامه دهید. این تأیید به‌تنهایی اطلاعات را ترمیم نمی‌کند.',
                      )
                    }
                  >
                    تأیید رفع خرابی
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {safety.data?.length === 0 ? <p>نسخهٔ ایمنی موجود نیست.</p> : null}
      </section>
    </div>
  )
}

export function DeveloperPage() {
  const { pathname } = useLocation()
  const suffix = pathname.slice('/developer'.length).replace(/\/$/, '')
  const client = useQueryClient()
  const [task, setTask] = useState<ConfirmationTask | null>(null)
  const [accepted, setAccepted] = useState<string | null>(null)
  const system = useQuery({
    queryKey: ['developer', 'system'],
    queryFn: () => developerGet<SystemStatus>('system'),
    refetchInterval: 10000,
  })
  const enabled = Boolean(
    system.data?.available && !system.data.maintenance_active && !system.data.maintenance_blocked,
  )
  const ask: Ask = (input, target, description = destructiveNote) => {
    setAccepted(null)
    setTask({
      title: operationLabels[input.action],
      target,
      description,
      submit: (confirmation) => startOperation(input, confirmation),
    })
  }
  if (!tabs.some(([path]) => path === suffix))
    return <PlaceholderPage title="صفحه پیدا نشد" variant="notFound" />
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold lg:text-3xl">پنل توسعه‌دهنده</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-text-dark">
          نگهداری آذین شاپ، بازیابی و بررسی امنیت
        </p>
      </div>
      <nav
        aria-label="بخش‌های پنل توسعه‌دهنده"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-4 dark:border-text-dark/15"
      >
        {tabs.map(([path, label]) => (
          <NavLink
            key={path}
            to={`/developer${path}`}
            end
            className={({ isActive }) =>
              `focus-ring inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${isActive ? 'bg-accent text-on-accent' : 'bg-white dark:bg-text-dark/10'}`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      {accepted ? (
        <p role="status" className="text-sm leading-7">
          {accepted}
        </p>
      ) : null}
      {system.data?.maintenance_blocked ? (
        <p role="alert" className="form-error">
          {developerReason('operator_reconciliation_required')}
        </p>
      ) : system.data?.maintenance_active ? (
        <p role="status" className="text-sm">
          عملیات نگهداری در حال اجرا است.
        </p>
      ) : null}
      {['', '/maintenance', '/backups'].includes(suffix) ? (
        <QueryNotice
          pending={system.isPending}
          error={system.error}
          retry={() => void system.refetch()}
        />
      ) : null}
      {system.data?.available === false && ['', '/maintenance', '/backups'].includes(suffix) ? (
        <p role="note" className={panel}>
          {developerReason('host_helper_unavailable')} عملیات سرور تا آماده‌سازی سرویس غیرفعال است.
        </p>
      ) : null}
      {suffix === '' && system.data?.available ? <SystemOverview system={system.data} /> : null}
      {suffix === '/maintenance' && system.data?.available ? (
        <Maintenance system={system.data} ask={ask} />
      ) : null}
      {suffix === '/backups' ? (
        <>
          <BackupsPage onOperation={ask} maintenanceEnabled={enabled} />
          <RecoveryBackups ask={ask} enabled={enabled} />
        </>
      ) : null}
      {suffix === '/settings' ? <BackupSettingsSection /> : null}
      {suffix === '/recovery' ? <Recovery askConfirmation={setTask} /> : null}
      {suffix === '/security' ? <SecurityEvents /> : null}
      {suffix === '/accounts' ? <Accounts /> : null}
      {suffix === '/alerts' ? <SystemAlerts /> : null}
      {task ? (
        <DeveloperConfirmation
          task={task}
          onClose={() => setTask(null)}
          onSuccess={() => {
            setTask(null)
            setAccepted(
              task.successMessage ??
                'درخواست ثبت شد. نتیجهٔ عملیات سرور را در بخش «عملیات و انتشار» بررسی کنید؛ ثبت درخواست به معنی پایان موفق نیست.',
            )
            void client.invalidateQueries()
          }}
        />
      ) : null}
    </div>
  )
}
