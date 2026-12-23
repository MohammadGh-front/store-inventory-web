import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderApp } from './test/render'
import { admin, serve, type Reply } from './test/server'
import type { Product } from './products'

const ok = (data?: unknown): Reply => ({ status: 200, data })
const product: Product = {
  id: 21,
  name: 'دکمه آزمایشی',
  code: 'm36',
  supplier: 'فروشنده',
  purchase_price: '1000',
  purchase_price_date: '1402/01/15',
  retail_price: 'توافقی',
  wholesale_price: null,
  image: null,
  version: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

it('mobile pills share the desktop filter, announce selection and keep empty export available', async () => {
  const requests: string[] = []
  let exported: unknown
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  serve({
    'GET /auth/me': ok(admin),
    'GET /products/incomplete': (config) => {
      requests.push((config.params as { reason: string }).reason)
      return ok({ items: [], total: 0, next_cursor: null })
    },
    'GET /products/incomplete/export': (config) => {
      exported = config.params
      return ok('bytes')
    },
  })
  renderApp('/incomplete-products')
  await screen.findByText('همه قیمت‌ها کامل هستند')
  expect(screen.getByRole('button', { name: 'قیمت' })).toHaveAttribute('aria-pressed', 'true')
  for (const [label, reason, message] of [
    ['کد', 'code', 'همه محصولات کد دارند'],
    ['تأمین‌کننده', 'supplier', 'همه محصولات تأمین‌کننده دارند'],
  ] as const) {
    fireEvent.click(screen.getByRole('button', { name: label }))
    await screen.findByText(message)
    expect(screen.getByRole('combobox', { name: 'نمایش' })).toHaveValue(reason)
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true')
    expect(requests.at(-1)).toBe(reason)
  }
  fireEvent.click(screen.getByRole('button', { name: 'خروجی اکسل' }))
  await waitFor(() => expect(exported).toEqual({ reason: 'supplier' }))
})

it('returns to the selected filter if a product disappears before the edit form loads', async () => {
  let present = true
  serve({
    'GET /auth/me': ok(admin),
    'GET /products/incomplete': () =>
      ok({
        items: present ? [{ ...product, supplier: null }] : [],
        total: present ? 1 : 0,
        next_cursor: null,
      }),
    'GET /products/21': () => {
      present = false
      return { status: 404, data: { detail: { code: 'product_not_found' } } }
    },
  })
  renderApp('/incomplete-products?reason=supplier')
  fireEvent.click(await screen.findByRole('link', { name: `تکمیل ${product.name}` }))
  await screen.findByText('محصول پیدا نشد.')
  expect(screen.getByRole('link', { name: 'بستن' })).toHaveAttribute(
    'href',
    '/incomplete-products?reason=supplier',
  )
  fireEvent.click(screen.getByRole('link', { name: 'بستن' }))
  await screen.findByText('همه محصولات تأمین‌کننده دارند.')
  expect(screen.getByRole('combobox', { name: 'نمایش' })).toHaveValue('supplier')
})

it('defaults to price and resets pagination/count when switching reasons; export follows selection', async () => {
  const requests: { reason: string; cursor?: string }[] = []
  let exported: unknown
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  serve({
    'GET /auth/me': ok(admin),
    'GET /products/incomplete': (config) => {
      const params = config.params as { reason: string; cursor?: string }
      requests.push(params)
      if (params.reason === 'supplier') return ok({ items: [], total: 0, next_cursor: null })
      if (params.reason === 'code')
        return ok({ items: [{ ...product, code: null }], total: 1, next_cursor: null })
      return ok({
        items: [{ ...product, id: params.cursor ? 22 : 21 }],
        total: 2,
        next_cursor: params.cursor ? null : 'price-next',
      })
    },
    'GET /products/incomplete/export': (config) => {
      exported = config.params
      return ok('bytes')
    },
  })
  renderApp('/incomplete-products')
  const select = await screen.findByRole('combobox', { name: 'نمایش' })
  await screen.findByText('۲ محصول با قیمت ناقص')
  expect(select).toHaveValue('price')
  expect(screen.getByText('بدون قیمت عمده')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'نمایش بیشتر' }))
  await waitFor(() => expect(requests.some((value) => value.cursor === 'price-next')).toBe(true))
  fireEvent.change(select, { target: { value: 'code' } })
  await screen.findByText('۱ محصول بدون کد')
  expect(screen.queryByRole('button', { name: 'نمایش بیشتر' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'خروجی اکسل' }))
  await waitFor(() => expect(exported).toEqual({ reason: 'code' }))
  const previousPriceRequests = requests.filter((value) => value.reason === 'price').length
  fireEvent.change(select, { target: { value: 'price' } })
  await screen.findByText('۲ محصول با قیمت ناقص')
  await waitFor(() =>
    expect(requests.filter((value) => value.reason === 'price').length).toBeGreaterThan(
      previousPriceRequests,
    ),
  )
  expect(screen.getAllByText(product.name)).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'نمایش بیشتر' })).toBeInTheDocument()
  expect(
    requests
      .filter((value) => value.reason === 'price')
      .slice(previousPriceRequests)
      .every((value) => value.cursor === undefined),
  ).toBe(true)
  fireEvent.change(select, { target: { value: 'supplier' } })
  await screen.findByText('همه محصولات تأمین‌کننده دارند.')
  expect(
    requests
      .filter((value) => value.reason !== 'price')
      .every((value) => value.cursor === undefined),
  ).toBe(true)
})

it.each([
  {
    reason: 'price',
    field: 'wholesale_price',
    label: 'قیمت عمده – اختیاری',
    empty: 'قیمت خرید، تک و عمده همه محصولات کامل است.',
  },
  { reason: 'code', field: 'code', label: 'کد', empty: 'همه محصولات کد دارند.' },
  {
    reason: 'supplier',
    field: 'supplier',
    label: 'تأمین‌کننده',
    empty: 'همه محصولات تأمین‌کننده دارند.',
  },
])(
  'retains $reason through cancel and successful completion',
  async ({ reason, field, label, empty }) => {
    let remaining = true
    let saved: unknown
    const initial = { ...product, [field]: null }
    serve({
      'GET /auth/me': ok(admin),
      'GET /products/incomplete': (config) => {
        expect((config.params as { reason: string }).reason).toBe(reason)
        return ok({
          items: remaining ? [initial] : [],
          total: remaining ? 1 : 0,
          next_cursor: null,
        })
      },
      'GET /products/21': ok(initial),
      'PATCH /products/21': (config) => {
        saved = JSON.parse(config.data as string)
        remaining = false
        return ok({ ...initial, [field]: '1234', version: 2 })
      },
    })
    renderApp(`/incomplete-products?reason=${reason}`)
    fireEvent.click(await screen.findByRole('link', { name: `تکمیل ${product.name}` }))
    await screen.findByLabelText('نام محصول')
    const destination =
      reason === 'price' ? '/incomplete-products' : `/incomplete-products?reason=${reason}`
    expect(screen.getByRole('link', { name: 'بستن' })).toHaveAttribute('href', destination)
    fireEvent.click(screen.getByRole('link', { name: 'بستن' }))
    fireEvent.click(await screen.findByRole('link', { name: `تکمیل ${product.name}` }))
    fireEvent.change(await screen.findByLabelText(label), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    await screen.findByText(empty)
    expect(saved).toEqual({ [field]: '1234', version: 1 })
    expect(screen.queryByRole('link', { name: `تکمیل ${product.name}` })).not.toBeInTheDocument()
  },
)
