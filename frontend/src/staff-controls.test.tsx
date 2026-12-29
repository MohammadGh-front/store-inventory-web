import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { renderApp } from './test/render'
import { admin, staff, serve, type Reply } from './test/server'
import { defaultContacts } from './catalog-contacts'
afterEach(() => vi.unstubAllGlobals())
const ok = (data: unknown): Reply => ({ status: 200, data })
const product = {
  id: 1,
  name: 'محصول تازه',
  retail_price: null,
  wholesale_price: null,
  purchase_price: null,
  purchase_price_date: null,
  image: null,
  version: 1,
  created_at: '2026-12-29T00:00:00Z',
  updated_at: '2026-12-29T00:00:00Z',
}

it('saves only a name, with all other inputs optional and no optional-label noise', async () => {
  let body: unknown
  serve({
    'GET /auth/me': ok(admin),
    'POST /products': (config) => {
      body = JSON.parse(config.data as string)
      return ok(product)
    },
    'GET /products/1': ok(product),
    'GET /products/1/history': ok([]),
  })
  renderApp('/products/new')
  fireEvent.change(await screen.findByLabelText('نام محصول'), { target: { value: 'محصول تازه' } })
  expect(screen.getByLabelText('قیمت تک')).not.toBeRequired()
  expect(document.querySelector('form')).not.toHaveTextContent('اختیاری')
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  await screen.findByRole('heading', { name: product.name })
  expect(body).toEqual({ name: product.name })
})

it('keeps hidden purchase fields out of Staff forms and blocks writes under global lock', async () => {
  const calls = serve({
    'GET /auth/me': ok(staff),
    'GET /products/access': ok({
      locked: true,
      limit: 30,
      used: 0,
      remaining: 30,
      hidden_fields: [...staff.hidden_fields, 'purchase_price', 'purchase_price_date'],
    }),
  })
  renderApp('/products/new')
  await screen.findByLabelText('نام محصول')
  expect(screen.queryByLabelText('قیمت خرید')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('تاریخ')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ذخیره' })).toBeDisabled()
  expect(screen.getByRole('status')).toHaveTextContent('قفل شده')
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('renders dynamic catalog contact text and normalized clickable phones', async () => {
  serve({
    'GET /public/products': ok({
      items: [product],
      next_cursor: null,
      contacts: {
        ...defaultContacts,
        title: 'عنوان تازه',
        store_title: 'فروشگاه تازه',
        address: 'نشانی تازه',
        phones: ['۰۲۱-۱۲۳۴۵۶۷۸'],
      },
    }),
  })
  renderApp('/catalog')
  await screen.findByRole('heading', { name: 'عنوان تازه' })
  expect(screen.getByRole('link', { name: 'تماس با شماره ۰۲۱-۱۲۳۴۵۶۷۸' })).toHaveAttribute(
    'href',
    'tel:+982112345678',
  )
  expect(screen.getByText('نشانی تازه')).toBeVisible()
})

it('uploads only the newest prepared selection once, never a cancelled/replaced original', async () => {
  let first: (bitmap: ImageBitmap) => void = () => {}
  let second: (bitmap: ImageBitmap) => void = () => {}
  const decode = vi.fn()
  vi.stubGlobal('createImageBitmap', decode)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
    callback(new Blob(['compressed'], { type })),
  )
  decode
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          first = resolve
        }),
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          second = resolve
        }),
    )
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:newest')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  let uploaded: unknown
  const calls = serve({
    'GET /auth/me': ok(admin),
    'POST /products/save': (config) => {
      uploaded = (config.data as FormData).get('image')
      return ok(product)
    },
    'GET /products/1': ok(product),
    'GET /products/1/history': ok([]),
  })
  renderApp('/products/new')
  fireEvent.change(await screen.findByLabelText('نام محصول'), { target: { value: product.name } })
  fireEvent.change(screen.getByLabelText('انتخاب تصویر'), {
    target: { files: [new File(['first'], 'first.jpg', { type: 'image/jpeg' })] },
  })
  expect(screen.getByRole('button', { name: 'ذخیره' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('گرفتن عکس'), {
    target: { files: [new File(['second'], 'second.jpg', { type: 'image/jpeg' })] },
  })
  const prepared = new File(['compressed'], 'second.webp', { type: 'image/webp' })
  await act(async () => {
    second({ width: 20, height: 10, close: vi.fn() } as unknown as ImageBitmap)
  })
  await act(async () => {
    first({ width: 20, height: 10, close: vi.fn() } as unknown as ImageBitmap)
  })
  expect(calls.filter((call) => /^(POST|PUT)/.test(call))).toEqual([])
  await waitFor(() => expect(screen.getByRole('button', { name: 'ذخیره' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  await screen.findByRole('heading', { name: product.name })
  expect((uploaded as File).name).toBe('second.webp')
  expect((uploaded as File).type).toBe('image/webp')
  expect((uploaded as File).size).toBe(prepared.size)
  expect(calls.filter((call) => /^(POST|PUT)/.test(call))).toEqual(['POST /products/save'])
})

it('lets Admin save policy and reset only the selected Staff counter', async () => {
  let used = 2
  let policy: unknown
  const settings = {
    catalog_enabled: false,
    catalog_url: null,
    bale_enabled: false,
    bale_bot_token: '',
    bale_chat_id: '',
    staff_daily_limit: 2,
    staff_editing_locked: false,
    hide_purchase_price_from_staff: false,
  }
  const calls = serve({
    'GET /auth/me': ok(admin),
    'GET /settings': ok(settings),
    'GET /settings/staff': () =>
      ok({ items: [{ id: 7, display_name: 'همکار فروشگاه', used, remaining: 2 - used }] }),
    'POST /settings/staff/7/reset': () => {
      used = 0
      return ok({ used: 0 })
    },
    'PATCH /settings': (config) => {
      policy = JSON.parse(config.data as string)
      return ok({ ...settings, ...(policy as object) })
    },
  })
  renderApp('/settings')
  fireEvent.click(await screen.findByRole('button', { name: 'ریست شمارنده تغییرات همکار فروشگاه' }))
  await screen.findByText('مصرف‌شده: ۰ · باقی‌مانده: ۲')
  fireEvent.click(screen.getByLabelText('پنهان کردن قیمت خرید از کارکنان'))
  fireEvent.click(screen.getByLabelText('قفل تغییر محصولات برای کارکنان'))
  fireEvent.click(screen.getByLabelText('تغییرات نامحدود'))
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره دسترسی کارکنان' }))
  await screen.findByText('تنظیمات کارکنان ذخیره شد.')
  expect(policy).toEqual({
    hide_purchase_price_from_staff: true,
    staff_editing_locked: true,
    staff_daily_limit: null,
  })
  expect(calls).toContain('POST /settings/staff/7/reset')
})

it('reports a newly locked Staff delete immediately and refreshes the policy', async () => {
  let locked = false
  const message = 'تغییر محصولات برای کارکنان توسط مدیر قفل شده است.'
  serve({
    'GET /auth/me': ok(staff),
    'GET /products/1': ok(product),
    'GET /products/1/history': ok([]),
    'GET /products/access': () =>
      ok({ locked, limit: 30, used: 0, remaining: 30, hidden_fields: staff.hidden_fields }),
    'DELETE /products/1': () => {
      locked = true
      return { status: 423, data: { detail: { code: 'staff_editing_locked', message } } }
    },
  })
  renderApp('/products/1')
  fireEvent.click(await screen.findByRole('button', { name: 'حذف' }))
  fireEvent.click(screen.getByRole('button', { name: 'بله، حذف شود' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  await waitFor(() => expect(screen.getByRole('button', { name: 'بله، حذف شود' })).toBeDisabled())
  expect(screen.getByRole('heading', { name: product.name })).toBeVisible()
})
