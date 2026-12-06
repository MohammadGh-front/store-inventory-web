import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { OutboxRow } from './bale'
import { renderApp } from './test/render'
import { admin, serve, type Reply } from './test/server'

const ok = (data?: unknown): Reply => ({ status: 200, data })
const me = { 'GET /auth/me': ok(admin) }

const fullSettings = {
  catalog_enabled: false,
  catalog_url: null,
  bale_enabled: false,
  bale_bot_token: '',
  bale_chat_id: '',
}

describe('بخش پیام‌رسان بله در تنظیمات', () => {
  it('وضعیت و مقادیر ذخیره‌شده را نشان می‌دهد', async () => {
    serve({
      ...me,
      'GET /settings': ok({ ...fullSettings, bale_enabled: true, bale_chat_id: '987' }),
    })
    renderApp('/settings')

    const toggle = await screen.findByRole('switch', { name: 'پیام‌رسان بله' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('شناسه چت')).toHaveValue('987')
  })

  it('با زدن کلید، وضعیت و مقادیر فعلی فرم را با هم ذخیره می‌کند', async () => {
    const bodies: unknown[] = []
    serve({
      ...me,
      'GET /settings': ok(fullSettings),
      'PATCH /settings': (config) => {
        const body = JSON.parse(config.data as string)
        bodies.push(body)
        return ok({ ...fullSettings, ...body })
      },
    })
    renderApp('/settings')

    fireEvent.change(await screen.findByLabelText('توکن ربات'), {
      target: { value: 'secret-token' },
    })
    fireEvent.change(screen.getByLabelText('شناسه چت'), { target: { value: '555' } })
    fireEvent.click(screen.getByRole('switch', { name: 'پیام‌رسان بله' }))

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      bale_enabled: true,
      bale_bot_token: 'secret-token',
      bale_chat_id: '555',
    })
  })

  it('با زدن «ذخیره»، مقادیر فرم را بدون تغییر وضعیت ارسال می‌کند', async () => {
    const bodies: unknown[] = []
    serve({
      ...me,
      'GET /settings': ok(fullSettings),
      'PATCH /settings': (config) => {
        bodies.push(JSON.parse(config.data as string))
        return ok(fullSettings)
      },
    })
    renderApp('/settings')

    fireEvent.change(await screen.findByLabelText('توکن ربات'), { target: { value: 'tok' } })
    fireEvent.change(screen.getByLabelText('شناسه چت'), { target: { value: '111' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      bale_enabled: false,
      bale_bot_token: 'tok',
      bale_chat_id: '111',
    })
  })

  it('در صورت خطا پیام می‌دهد', async () => {
    serve({ ...me, 'GET /settings': ok(fullSettings), 'PATCH /settings': { status: 500 } })
    renderApp('/settings')

    fireEvent.click(await screen.findByRole('switch', { name: 'پیام‌رسان بله' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('تغییر ذخیره نشد.')
  })

  it('توکن ماسک‌شده را بدون تغییر دوباره می‌فرستد و تایپ مقدار تازه را جایگزین می‌کند', async () => {
    const bodies: unknown[] = []
    serve({
      ...me,
      'GET /settings': ok({ ...fullSettings, bale_bot_token: '********' }),
      'PATCH /settings': (config) => {
        const body = JSON.parse(config.data as string)
        bodies.push(body)
        return ok({ ...fullSettings, ...body })
      },
    })
    renderApp('/settings')

    const tokenField = await screen.findByLabelText('توکن ربات')
    expect(tokenField).toHaveAttribute('type', 'password')
    expect(tokenField).toHaveValue('********')

    // Saving without touching the token re-sends the mask; the backend keeps the old one.
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ bale_bot_token: '********' })

    // Typing a real value replaces it.
    fireEvent.change(tokenField, { target: { value: 'a-new-real-token' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    await waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[1]).toMatchObject({ bale_bot_token: 'a-new-real-token' })
  })

  it('پیوند صف پیام‌های بله به /bale-outbox می‌رود', async () => {
    serve({ ...me, 'GET /settings': ok(fullSettings) })
    renderApp('/settings')

    expect(await screen.findByRole('link', { name: 'صف پیام‌های بله' })).toHaveAttribute(
      'href',
      '/bale-outbox',
    )
  })
})

describe('صف پیام‌های بله', () => {
  const row = (overrides: Partial<OutboxRow> = {}): OutboxRow => ({
    id: '11111111-1111-1111-1111-111111111111',
    event_type: 'product_created',
    text: '➕ محصول جدید ثبت شد\n📦 نام محصول: شیر',
    status: 'pending',
    retry_count: 0,
    created_at: '2026-12-03T10:00:00+00:00',
    updated_at: '2026-12-03T10:00:00+00:00',
    ...overrides,
  })

  it('پیام‌ها را با وضعیت نشان می‌دهد و فقط پیام ناموفق دکمه دارد', async () => {
    serve({
      ...me,
      'GET /bale-outbox': ok([
        row({ id: '1', status: 'pending' }),
        row({ id: '2', status: 'failed', retry_count: 5, text: 'پیام ناموفق' }),
      ]),
    })
    renderApp('/bale-outbox')

    expect(await screen.findByText('➕ محصول جدید ثبت شد', { exact: false })).toBeInTheDocument()
    const pendingRow = screen.getByText('در صف').closest('li')!
    expect(within(pendingRow).queryByRole('button', { name: 'تلاش دوباره' })).toBeNull()

    const failedRow = screen.getByText('پیام ناموفق').closest('li')!
    expect(within(failedRow).getByText('ناموفق')).toBeInTheDocument()
    expect(within(failedRow).getByText('تلاش ۵ بار')).toBeInTheDocument()
    expect(within(failedRow).getByRole('button', { name: 'تلاش دوباره' })).toBeInTheDocument()
    expect(within(failedRow).getByRole('button', { name: 'حذف پیام' })).toBeInTheDocument()
  })

  it('تلاش دوباره و حذف درخواست درست را می‌فرستند و فهرست را تازه می‌کنند', async () => {
    const calls: string[] = []
    let rows = [row({ id: '2', status: 'failed' })]
    serve({
      ...me,
      'GET /bale-outbox': () => {
        calls.push('list')
        return ok(rows)
      },
      'POST /bale-outbox/2/retry': () => {
        calls.push('retry')
        rows = [row({ id: '2', status: 'pending' })]
        return ok(rows[0])
      },
    })
    renderApp('/bale-outbox')

    fireEvent.click(await screen.findByRole('button', { name: 'تلاش دوباره' }))
    await waitFor(() => expect(screen.getByText('در صف')).toBeInTheDocument())
    expect(calls).toEqual(['list', 'retry', 'list'])
  })

  it('حذف پیام ناموفق را از فهرست برمی‌دارد', async () => {
    let rows = [row({ id: '2', status: 'failed' })]
    serve({
      ...me,
      'GET /bale-outbox': () => ok(rows),
      'DELETE /bale-outbox/2': () => {
        rows = []
        return { status: 204 }
      },
    })
    renderApp('/bale-outbox')

    fireEvent.click(await screen.findByRole('button', { name: 'حذف پیام' }))
    await waitFor(() => expect(screen.getByText('صف پیام‌های بله خالی است.')).toBeInTheDocument())
  })

  it('فهرست خالی و خطای بارگذاری را نشان می‌دهد', async () => {
    const replies: Reply[] = [{ status: 500 }, ok([])]
    serve({ ...me, 'GET /bale-outbox': () => replies.shift() ?? ok([]) })
    renderApp('/bale-outbox')

    expect(await screen.findByRole('alert')).toHaveTextContent('صف پیام‌ها بارگذاری نشد.')
    fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }))
    expect(await screen.findByText('صف پیام‌های بله خالی است.')).toBeInTheDocument()
  })
})
