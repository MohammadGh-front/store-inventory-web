import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { api } from './api'
import { renderApp } from './test/render'
import { admin, developer, serve, signedOutRoutes, staff } from './test/server'

const ok = (data: unknown) => ({ status: 200, data })
const system = {
  available: true,
  current_commit: 'a'.repeat(40),
  containers: [],
  deploy_available: true,
  maintenance_active: false,
}
const versions = {
  available: true,
  current_commit: system.current_commit,
  items: [{ commit: 'b'.repeat(40), title: 'نسخهٔ بررسی‌شده' }],
}
describe('دسترسی پنل توسعه‌دهنده', () => {
  it.each([admin, staff, null])('مسیر پنهان را برای نقش غیرمجاز ۴۰۴ نشان می‌دهد', async (user) => {
    const calls = serve(user ? { 'GET /auth/me': ok(user) } : signedOutRoutes)
    renderApp('/developer/maintenance')
    expect(await screen.findByRole('heading', { name: 'صفحه پیدا نشد' })).toBeInTheDocument()
    expect(screen.queryByText('پنل توسعه‌دهنده')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('رمز عبور')).not.toBeInTheDocument()
    expect(calls.some((call) => /\/(developer|backups)/.test(call))).toBe(false)
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    )
  })
  it('Admin تنظیمات پشتیبان و لینک پنل ندارد', async () => {
    const calls = serve({
      'GET /auth/me': ok(admin),
      'GET /settings': ok({
        catalog_enabled: false,
        catalog_url: null,
        bale_enabled: false,
        bale_bot_token: '',
        bale_chat_id: '',
      }),
    })
    renderApp('/settings')
    await screen.findByRole('heading', { name: 'کاتالوگ مشتریان' })
    expect(screen.queryByRole('heading', { name: 'پشتیبان‌گیری خودکار' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'پنل توسعه‌دهنده' })).not.toBeInTheDocument()
    expect(calls.some((call) => call.includes('/backups'))).toBe(false)
  })
  it('انتشار فقط از فهرست مجاز، با تأیید و رمز عبور انجام می‌شود', async () => {
    const bodies: Record<string, unknown>[] = []
    serve({
      'GET /auth/me': ok(developer),
      'GET /developer/system': ok(system),
      'GET /developer/versions': ok(versions),
      'GET /developer/operations': ok({ items: [] }),
      'POST /developer/operations': (request) => {
        bodies.push(JSON.parse(request.data as string) as Record<string, unknown>)
        return { status: 202, data: { id: 'job', status: 'queued' } }
      },
    })
    renderApp('/developer/maintenance')
    const deploy = await screen.findByRole('button', { name: 'انتشار آخرین نسخهٔ تأییدشده' })
    fireEvent.click(deploy)
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(new RegExp(`هدف: ${'b'.repeat(40)}`))).toBeInTheDocument()
    const submit = dialog.getByRole('button', { name: 'تأیید و اجرا' })
    expect(submit).toBeDisabled()
    const password = dialog.getByLabelText('رمز عبور فعلی')
    expect(password).toHaveAttribute('type', 'password')
    fireEvent.change(password, { target: { value: 'private-test-password' } })
    expect(submit).toBeDisabled()
    fireEvent.click(dialog.getByRole('checkbox'))
    fireEvent.click(submit)
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      action: 'deploy',
      version: 'b'.repeat(40),
      current_password: 'private-test-password',
      confirmed: true,
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      'ثبت درخواست به معنی پایان موفق نیست',
    )
    expect(document.body).not.toHaveTextContent('private-test-password')
  })
  it('بازیابی فقط S3 را با منبع و کلید انتخاب‌شده می‌فرستد', async () => {
    const key = 'backups/11111111-1111-4111-8111-111111111111/backup_2026-12-14_12-00-00.tar.gz.gpg'
    const bodies: Record<string, unknown>[] = []
    serve({
      'GET /auth/me': ok(developer),
      'GET /developer/system': ok(system),
      'GET /developer/s3-backups': ok({
        available: true,
        items: [{ object_key: key, size: 1024, modified_at: '2026-12-14T12:00:00Z' }],
      }),
      'POST /developer/operations': (request) => {
        bodies.push(JSON.parse(request.data as string) as Record<string, unknown>)
        return { status: 202, data: {} }
      },
    })
    renderApp('/developer/backups')
    const restore = await screen.findByRole('button', { name: 'بازیابی از S3' })
    await waitFor(() => expect(restore).toBeEnabled())
    fireEvent.click(restore)
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(/ابتدا پشتیبان ایمنی/)).toBeInTheDocument()
    fireEvent.change(dialog.getByLabelText('رمز عبور فعلی'), { target: { value: 'secret' } })
    fireEvent.click(dialog.getByRole('checkbox'))
    fireEvent.click(dialog.getByRole('button', { name: 'تأیید و اجرا' }))
    await waitFor(() =>
      expect(bodies[0]).toMatchObject({ action: 'restore', source: 's3', object_key: key }),
    )
  })
})

it('نشست منقضی ۴۰۴ را فقط برای Developer یک بار تمدید می‌کند', async () => {
  let valid = false
  serve({
    'GET /auth/me': () => {
      valid = true
      return ok(developer)
    },
    'GET /developer/users': () =>
      valid ? ok([]) : { status: 404, data: { detail: { code: 'not_found' } } },
  })
  expect((await api.get('/developer/users')).data).toEqual([])
  const calls = serve({
    'GET /auth/me': ok(admin),
    'GET /developer/users': { status: 404, data: { detail: { code: 'not_found' } } },
  })
  await expect(api.get('/developer/users')).rejects.toThrow()
  expect(calls.filter((call) => call === 'GET /developer/users')).toHaveLength(1)
})
