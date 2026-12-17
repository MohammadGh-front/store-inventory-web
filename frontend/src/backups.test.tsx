import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { BackupRow } from './backups'
import { BACKUP_IN_PROGRESS_MESSAGE } from './api'
import { renderApp } from './test/render'
import { developer, defaultBackupSettings, serve, staff, type Reply } from './test/server'

const ok = (data?: unknown): Reply => ({ status: 200, data })
const me = { 'GET /auth/me': ok(developer) }
const job: BackupRow = {
  id: '11111111-1111-4111-8111-111111111111',
  trigger: 'manual',
  status: 'succeeded',
  stage: 'complete',
  attempts: 1,
  filename: 'backup_2026-12-05_02-00-00.tar.gz.gpg',
  size: 2048,
  sha256: 'a'.repeat(64),
  error_code: null,
  created_at: '2026-12-05T02:00:00+00:00',
  updated_at: '2026-12-05T02:01:00+00:00',
  completed_at: '2026-12-05T02:01:00+00:00',
  next_attempt_at: null,
  s3_status: 'skipped',
  s3_attempts: 0,
  s3_error_code: null,
}
const page = (...items: BackupRow[]) => ok({ items, next_offset: null })

describe('پشتیبان‌های توسعه‌دهنده', () => {
  it('وضعیت محلی و ابری را جدا نشان می‌دهد و عملیات سرور بدون helper غیرفعال است', async () => {
    serve({
      ...me,
      'GET /backups': page({ ...job, s3_status: 'failed', s3_error_code: 's3_upload_failed' }),
    })
    renderApp('/developer/backups')
    const row = (await screen.findByText('درخواست دستی · آماده دریافت')).closest('li')!
    expect(within(row).getByText('ارسال ناموفق')).toBeInTheDocument()
    expect(within(row).getByText('۲ کیلوبایت')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: /دریافت فایل/ })).toBeEnabled()
    expect(within(row).getByRole('button', { name: 'تلاش دوباره ارسال' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'حذف پشتیبان' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'بازیابی محلی' })).toBeDisabled()
  })

  it('درخواست را ثبت می‌کند و مرحله واقعی کار را نشان می‌دهد', async () => {
    let started = false
    let posts = 0
    const active: BackupRow = {
      ...job,
      status: 'processing',
      stage: 'dumping_database',
      completed_at: null,
    }
    serve({
      ...me,
      'GET /backups': () => page(...(started ? [active] : [])),
      'POST /backups': () => {
        started = true
        posts += 1
        return { status: 202, data: active }
      },
    })
    renderApp('/developer/backups')
    const start = await screen.findByRole('button', { name: 'پشتیبان‌گیری اکنون' })
    await waitFor(() => expect(start).toBeEnabled())
    fireEvent.click(start)
    expect(await screen.findByText('تهیه نسخه پایگاه داده')).toBeInTheDocument()
    expect(start).toBeDisabled()
    expect(posts).toBe(1)
  })

  it('خطای درخواست دستی را بدون منتظر ماندن برای تلاش زمان‌بندی نشان می‌دهد', async () => {
    serve({
      ...me,
      'POST /backups': { status: 503, data: { detail: { code: 'backup_not_configured' } } },
    })
    renderApp('/developer/backups')
    const start = await screen.findByRole('button', { name: 'پشتیبان‌گیری اکنون' })
    await waitFor(() => expect(start).toBeEnabled())
    fireEvent.click(start)
    expect(await screen.findByRole('alert')).toHaveTextContent('با توسعه‌دهنده تماس بگیرید')
    expect(start).toBeEnabled()
  })

  it('پیش از دریافت، مجوز و نشست را بررسی می‌کند و دریافت را به مرورگر می‌سپارد', async () => {
    const anchors: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      anchors.push(this)
    })
    const calls = serve({ ...me, 'GET /backups': page(job), [`GET /backups/${job.id}`]: ok(job) })
    renderApp('/developer/backups')
    fireEvent.click(await screen.findByRole('button', { name: /دریافت فایل/ }))
    await waitFor(() => expect(anchors).toHaveLength(1))
    expect(calls).toContain(`GET /backups/${job.id}`)
    expect(anchors[0]?.getAttribute('href')).toBe(`/api/backups/${job.id}/download`)
    expect(anchors[0]?.download).toBe(job.filename)
  })

  it('تلاش دوباره فقط ارسال ابری را انجام می‌دهد', async () => {
    const paths: string[] = []
    serve({
      ...me,
      'GET /backups': page({ ...job, s3_status: 'failed' }),
      [`POST /backups/${job.id}/retry-upload`]: () => {
        paths.push(job.id)
        return ok(job)
      },
    })
    renderApp('/developer/backups')
    fireEvent.click(await screen.findByRole('button', { name: 'تلاش دوباره ارسال' }))
    await waitFor(() => expect(paths).toEqual([job.id]))
  })

  it('صفحه بعد را بارگذاری می‌کند و ردیف تکراری ندارد', async () => {
    const offsets: number[] = []
    const older = { ...job, id: '22222222-2222-4222-8222-222222222222', status: 'expired' as const }
    serve({
      ...me,
      'GET /backups': (config) => {
        const offset = (config.params as { offset: number }).offset
        offsets.push(offset)
        return offset ? page(job, older) : ok({ items: [job], next_offset: 50 })
      },
    })
    renderApp('/developer/backups')
    fireEvent.click(await screen.findByRole('button', { name: 'نمایش بیشتر' }))
    expect(await screen.findByText('درخواست دستی · پایان نگه‌داری')).toBeInTheDocument()
    expect(screen.getAllByText('درخواست دستی · آماده دریافت')).toHaveLength(1)
    expect(offsets).toEqual([0, 50])
  })

  it('وقتی کلید سرور آماده نیست شروع را غیرفعال می‌کند ولی تاریخچه را نگه می‌دارد', async () => {
    serve({
      ...me,
      'GET /backups': page(job),
      'GET /backups/settings': ok({ ...defaultBackupSettings, available: false }),
    })
    renderApp('/developer/backups')
    expect(await screen.findByText(/برای آماده‌سازی با توسعه‌دهنده/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'پشتیبان‌گیری اکنون' })).toBeDisabled()
    expect(await screen.findByRole('button', { name: /دریافت فایل/ })).toBeEnabled()
  })

  it('برای کارمند هیچ داده پشتیبانی درخواست نمی‌کند', async () => {
    const calls = serve({ 'GET /auth/me': ok(staff) })
    renderApp('/developer/backups')
    expect(await screen.findByText('این نشانی در دسترس نیست.')).toBeInTheDocument()
    expect(calls.some((call) => call.includes('/backups'))).toBe(false)
  })
})

describe('تنظیمات پشتیبان', () => {
  const settings = {
    catalog_enabled: false,
    catalog_url: null,
    bale_enabled: false,
    bale_bot_token: '',
    bale_chat_id: '',
  }
  it('فقط تغییرها را می‌فرستد و کلیدهای ذخیره‌شده را پوشیده نگه می‌دارد', async () => {
    const bodies: unknown[] = []
    const configured = {
      ...defaultBackupSettings,
      config: {
        ...defaultBackupSettings.config,
        s3_access_key: '********',
        s3_secret_key: '********',
      },
    }
    serve({
      ...me,
      'GET /settings': ok(settings),
      'GET /backups/settings': ok(configured),
      'PATCH /backups/settings': (request) => {
        bodies.push(JSON.parse(request.data as string))
        return ok({ ...configured, config: { ...configured.config, retention_days: 14 } })
      },
    })
    renderApp('/developer/settings')
    const days = await screen.findByLabelText('مدت نگه‌داری نسخه‌ها (روز)')
    expect(screen.getByLabelText('کلید محرمانه S3')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('کلید محرمانه S3')).toHaveValue('********')
    fireEvent.change(days, { target: { value: '۱۴' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره تنظیمات پشتیبان' }))
    await waitFor(() => expect(bodies).toEqual([{ retention_days: 14 }]))
    expect(await screen.findByText('تنظیمات پشتیبان ذخیره شد.')).toBeInTheDocument()
  })

  it.each(['۰', '-1'])('مدت نامعتبر %s را بدون ارسال رد می‌کند', async (value) => {
    const calls = serve({ ...me, 'GET /settings': ok(settings) })
    renderApp('/developer/settings')
    const days = await screen.findByLabelText('مدت نگه‌داری نسخه‌ها (روز)')
    fireEvent.change(days, { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره تنظیمات پشتیبان' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('بزرگ‌تر از صفر')
    expect(days).toHaveFocus()
    expect(days).toHaveAttribute('aria-invalid', 'true')
    expect(calls).not.toContain('PATCH /backups/settings')
  })

  it('خطای ذخیره را نشان می‌دهد و مقدار واردشده را نگه می‌دارد', async () => {
    serve({ ...me, 'GET /settings': ok(settings), 'PATCH /backups/settings': { status: 500 } })
    renderApp('/developer/settings')
    const zone = await screen.findByLabelText('منطقه زمانی')
    fireEvent.change(zone, { target: { value: 'UTC' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره تنظیمات پشتیبان' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('دوباره تلاش کنید')
    expect(zone).toHaveValue('UTC')
  })
})

it('در هنگام پشتیبان‌گیری، پیام فارسی را نشان می‌دهد و ورودی محصول را نگه می‌دارد', async () => {
  serve({
    ...me,
    'POST /products': { status: 503, data: { detail: { code: 'backup_in_progress' } } },
  })
  renderApp('/products/new')
  fireEvent.change(await screen.findByLabelText('نام محصول'), {
    target: { value: 'محصول آزمایشی' },
  })
  fireEvent.change(screen.getByLabelText('قیمت تک'), { target: { value: '۵۰۰' } })
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(BACKUP_IN_PROGRESS_MESSAGE)
  expect(screen.getByLabelText('نام محصول')).toHaveValue('محصول آزمایشی')
})
