import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  backupError,
  useBackupSettings,
  useSaveBackupSettings,
  type BackupConfig,
  type BackupSettings,
} from '../backups'
import { faDigits, onlyDigits } from '../format'

const muted = 'text-sm leading-7 text-slate-600 dark:text-text-dark/80'

function initial(config: BackupConfig) {
  return { ...config, retention_days: faDigits(String(config.retention_days)) }
}

function BackupSettingsForm({ settings }: { settings: BackupSettings }) {
  const [form, setForm] = useState(() => initial(settings.config))
  const [invalidDays, setInvalidDays] = useState(false)
  const save = useSaveBackupSettings()

  function change<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setInvalidDays(false)
    save.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = form.retention_days.trim()
    const days = Number(onlyDigits(text))
    if (!/^[0-9۰-۹٠-٩]+$/.test(text) || !Number.isSafeInteger(days) || days < 1) {
      setInvalidDays(true)
      event.currentTarget.querySelector<HTMLInputElement>('#backup-retention')?.focus()
      return
    }
    const parsed: BackupConfig = { ...form, retention_days: days }
    const keys = Object.keys(parsed) as (keyof BackupConfig)[]
    const changes = Object.fromEntries(
      keys.filter((key) => parsed[key] !== settings.config[key]).map((key) => [key, parsed[key]]),
    )
    save.mutate(changes, { onSuccess: (saved) => setForm(initial(saved.config)) })
  }

  return (
    <form className="mt-5 space-y-6" onSubmit={submit}>
      {!settings.available ? (
        <p role="note" className={muted}>
          تهیه پشتیبان هنوز آماده نشده است. برای آماده‌سازی با توسعه‌دهنده تماس بگیرید؛ تنظیمات را
          می‌توانید از اینجا ذخیره کنید.
        </p>
      ) : null}
      <fieldset disabled={save.isPending}>
        <legend className="text-base font-bold">زمان‌بندی و نگه‌داری</legend>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="backup-time">
              ساعت پشتیبان‌گیری روزانه
            </label>
            <input
              id="backup-time"
              type="time"
              required
              dir="ltr"
              className="field-input"
              value={form.time}
              onChange={(event) => change('time', event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="backup-zone">
              منطقه زمانی
            </label>
            <input
              id="backup-zone"
              list="backup-zones"
              required
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="field-input"
              value={form.timezone}
              onChange={(event) => change('timezone', event.target.value)}
              aria-describedby="backup-zone-help"
            />
            <datalist id="backup-zones">
              <option value="Asia/Tehran" />
              <option value="UTC" />
            </datalist>
            <p id="backup-zone-help" className={`${muted} mt-1`}>
              برای ایران: <bdi>Asia/Tehran</bdi>
            </p>
          </div>
          <div>
            <label className="field-label" htmlFor="backup-retention">
              مدت نگه‌داری نسخه‌ها (روز)
            </label>
            <input
              id="backup-retention"
              required
              inputMode="numeric"
              dir="ltr"
              className="field-input"
              value={form.retention_days}
              onChange={(event) => change('retention_days', event.target.value)}
              aria-invalid={invalidDays || undefined}
              aria-describedby={invalidDays ? 'backup-days-error' : 'backup-retention-help'}
            />
            {invalidDays ? (
              <p
                id="backup-days-error"
                role="alert"
                className="mt-2 text-sm text-red-700 dark:text-red-300"
              >
                تعداد روز باید یک عدد صحیح بزرگ‌تر از صفر باشد.
              </p>
            ) : null}
          </div>
          <p id="backup-retention-help" className={`${muted} self-center`}>
            نسخه‌های قدیمی‌تر از این مدت، خودکار از سرور و فضای ابری پاک می‌شوند. نسخه‌های ایمنی تا
            تأیید پایداری و پایان حداقل زمان نگه‌داری محافظت می‌شوند.
          </p>
        </div>
      </fieldset>

      <fieldset
        disabled={save.isPending}
        className="border-t border-slate-200 pt-5 dark:border-text-dark/15"
      >
        <legend className="px-1 text-base font-bold">فضای ابری (S3)</legend>
        <label
          htmlFor="backup-cloud"
          className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium"
        >
          <input
            id="backup-cloud"
            type="checkbox"
            checked={form.s3_enabled}
            onChange={(event) => change('s3_enabled', event.target.checked)}
            className="focus-ring size-5 shrink-0 accent-accent"
          />
          ارسال نسخه رمزگذاری‌شده به فضای ابری
        </label>
        <p className={`${muted} mt-1`}>
          ارسال ابری جدا از تهیه نسخه روی سرور انجام می‌شود. ناموفق بودن ارسال، نسخه روی سرور را از
          بین نمی‌برد.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="backup-endpoint" className="field-label">
              نشانی سرویس S3
            </label>
            <input
              id="backup-endpoint"
              type="url"
              required={form.s3_enabled}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="field-input"
              value={form.s3_endpoint}
              onChange={(event) => change('s3_endpoint', event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="backup-bucket" className="field-label">
              نام مخزن (Bucket)
            </label>
            <input
              id="backup-bucket"
              required={form.s3_enabled}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="field-input"
              value={form.s3_bucket}
              onChange={(event) => change('s3_bucket', event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="backup-region" className="field-label">
              منطقه سرویس (Region)
            </label>
            <input
              id="backup-region"
              required
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="field-input"
              value={form.s3_region}
              onChange={(event) => change('s3_region', event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="backup-access" className="field-label">
              کلید دسترسی S3
            </label>
            <input
              id="backup-access"
              type="password"
              required={form.s3_enabled}
              dir="ltr"
              autoComplete="off"
              className="field-input"
              value={form.s3_access_key}
              onChange={(event) => change('s3_access_key', event.target.value)}
              aria-describedby="backup-secrets-help"
            />
          </div>
          <div>
            <label htmlFor="backup-secret" className="field-label">
              کلید محرمانه S3
            </label>
            <input
              id="backup-secret"
              type="password"
              required={form.s3_enabled}
              dir="ltr"
              autoComplete="off"
              className="field-input"
              value={form.s3_secret_key}
              onChange={(event) => change('s3_secret_key', event.target.value)}
              aria-describedby="backup-secrets-help"
            />
          </div>
        </div>
        <p id="backup-secrets-help" className={`${muted} mt-3`}>
          کلیدهای ذخیره‌شده نمایش داده نمی‌شوند. برای نگه‌داشتن آن‌ها، مقدار پوشیده را تغییر ندهید.
          برای پاک کردن کلیدها، ابتدا ارسال ابری را خاموش کنید.
        </p>
      </fieldset>
      {save.isError ? (
        <p role="alert" className="form-error">
          {backupError(save.error)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={save.isPending} className="primary-button w-auto">
          {save.isPending ? 'در حال ذخیره…' : 'ذخیره تنظیمات پشتیبان'}
        </button>
        {save.isSuccess ? (
          <p role="status" className={muted}>
            تنظیمات پشتیبان ذخیره شد.
          </p>
        ) : null}
      </div>
    </form>
  )
}

export function BackupSettingsSection() {
  const query = useBackupSettings()
  return (
    <section
      aria-labelledby="backup-settings-heading"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-text-dark/15 dark:bg-charcoal"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="backup-settings-heading" className="text-lg font-bold">
          پشتیبان‌گیری خودکار
        </h2>
        <Link
          to="/developer/backups"
          className="focus-ring inline-flex min-h-11 items-center rounded text-sm underline"
        >
          تاریخچه پشتیبان‌ها
        </Link>
      </div>
      {query.isPending ? (
        <p role="status" className={`${muted} mt-4`}>
          در حال بارگذاری تنظیمات پشتیبان…
        </p>
      ) : query.data ? (
        <BackupSettingsForm settings={query.data} />
      ) : (
        <p role="alert" className="form-error mt-4">
          {backupError(query.error)}{' '}
          <button type="button" className="min-h-11 underline" onClick={() => void query.refetch()}>
            تلاش دوباره
          </button>
        </p>
      )}
    </section>
  )
}
