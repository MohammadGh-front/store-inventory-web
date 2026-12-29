import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { faPrice } from './format'
import { renderApp } from './test/render'
import { admin, developer, serve, staff, type Reply } from './test/server'

const ok = (data?: unknown): Reply => ({ status: 200, data })
const item = {
  id: 1,
  name: 'محصول آزمایشی',
  image: null,
  retail_price: 'تماس بگیرید',
  wholesale_price: '۱۲,۰۰۰',
}
const product = {
  ...item,
  purchase_price: 'قیمت توافقی',
  purchase_price_date: '1402/01/15',
  dollar_price: '$8 + هزینه',
  code: 'code',
  supplier: 'supplier',
  version: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

describe('free-text prices and Staff budget feedback', () => {
  it('formats numeric text without precision loss and leaves other text unchanged', () => {
    expect(faPrice('۰۰۶۸٬۰۰۰')).toBe('۶۸٬۰۰۰')
    expect(faPrice('۹۰۰۷۱۹۹۲۵۴۷۴۰۹۹۳')).toBe('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳')
    expect(faPrice('تماس ۱۲۳ / $4')).toBe('تماس ۱۲۳ / $4')
    expect(faPrice('=SUM(1,2)')).toBe('=SUM(1,2)')
  })
  it('preserves every entered price character and puts dollar input after purchase date', async () => {
    const bodies: Record<string, unknown>[] = []
    serve({
      'GET /auth/me': ok(admin),
      'GET /products/1': ok(product),
      'GET /products/1/history': ok([]),
      'PATCH /products/1': (config) => {
        bodies.push(JSON.parse(config.data as string))
        return ok(product)
      },
    })
    renderApp('/products/1/edit')
    expect(await screen.findByLabelText('قیمت خرید')).toHaveValue('قیمت توافقی')
    const dollar = screen.getByLabelText('قیمت دلار')
    expect(
      screen.getByLabelText('تاریخ').compareDocumentPosition(dollar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    fireEvent.change(screen.getByLabelText('قیمت تک'), {
      target: { value: '  ۰۱۲,۳۴۵ + توافق ☎  ' },
    })
    fireEvent.change(dollar, { target: { value: '  دلار $8  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    await screen.findByRole('heading', { name: product.name })
    expect(bodies).toEqual([
      { retail_price: '۰۱۲,۳۴۵ + توافق ☎', dollar_price: 'دلار $8', version: 1 },
    ])
  })
  it('shows configured Persian quota error and retains the unsaved form', async () => {
    const message = 'سقف ۲ تغییر روزانه محصولات تکمیل شده است.'
    serve({
      'GET /auth/me': ok(staff),
      'POST /products': { status: 403, data: { detail: { code: 'staff_daily_limit', message } } },
    })
    renderApp('/products/new')
    fireEvent.change(await screen.findByLabelText('نام محصول'), { target: { value: 'نام جدید' } })
    expect(screen.queryByLabelText(/قیمت دلار/)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('قیمت تک'), { target: { value: 'متن قیمت' } })
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    expect(await screen.findByText(message)).toBeVisible()
    expect(screen.getByLabelText('قیمت تک')).toHaveValue('متن قیمت')
  })
  it('sends combined fields/image as one multipart save', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-image')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    let payload: unknown
    const calls = serve({
      'GET /auth/me': ok(staff),
      'GET /products/1': ok(product),
      'GET /products/1/history': ok([]),
      'POST /products/save': (config) => {
        const form = config.data as FormData
        payload = JSON.parse(form.get('payload') as string)
        expect(form.get('image')).toBeInstanceOf(File)
        return ok(product)
      },
    })
    renderApp('/products/1/edit')
    fireEvent.change(await screen.findByLabelText('نام محصول'), {
      target: { value: 'نام همراه تصویر' },
    })
    fireEvent.change(screen.getByLabelText('انتخاب تصویر'), {
      target: { files: [new File(['image'], 'photo.png', { type: 'image/png' })] },
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'ذخیره' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    await screen.findByRole('heading', { name: product.name })
    expect(payload).toEqual({
      product_id: 1,
      fields: { name: 'نام همراه تصویر', version: 1 },
      remove_image: false,
    })
    expect(calls.filter((call) => /^(POST|PUT|PATCH|DELETE)/.test(call))).toEqual([
      'POST /products/save',
    ])
  })
})

describe('public catalog controls', () => {
  it('switches modes and restores the preference without changing public contents', async () => {
    serve({ 'GET /public/products': ok({ items: [item], next_cursor: null }) })
    const first = renderApp('/catalog')
    expect(await screen.findByText('تماس بگیرید')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'نمایش لیست' }))
    expect(screen.getByRole('button', { name: 'نمایش لیست' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('list', { name: 'محصولات کاتالوگ' })).toHaveAttribute(
      'data-view',
      'list',
    )
    first.unmount()
    renderApp('/catalog')
    expect(await screen.findByRole('list', { name: 'محصولات کاتالوگ' })).toHaveAttribute(
      'data-view',
      'list',
    )
    fireEvent.click(screen.getByRole('button', { name: 'نمایش کارت/کاشی' }))
    expect(localStorage.getItem('store-inventory-catalog-view')).toBe('grid')
  })
  it('searches recognized Persian text immediately and reports permission/network errors', async () => {
    class Recognition {
      static last: Recognition
      lang = ''
      onresult: ((event: { results: { transcript: string }[][] }) => void) | null = null
      onerror: ((event: { error: string }) => void) | null = null
      onend: (() => void) | null = null
      start() {
        Recognition.last = this
      }
      abort() {}
    }
    vi.stubGlobal('SpeechRecognition', Recognition)
    vi.stubGlobal('isSecureContext', true)
    const searched: unknown[] = []
    try {
      serve({
        'GET /public/products': (config) => {
          searched.push((config.params as { q?: string }).q)
          return ok({ items: [item], next_cursor: null })
        },
      })
      renderApp('/catalog')
      await screen.findByText('تماس بگیرید')
      fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
      expect(Recognition.last.lang).toBe('fa-IR')
      act(() => {
        Recognition.last.onresult?.({ results: [[{ transcript: 'محصول تازه' }]] })
        Recognition.last.onend?.()
      })
      await waitFor(() => expect(searched).toContain('محصول تازه'))
      expect(screen.getByRole('searchbox')).toHaveValue('محصول تازه')
      fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
      act(() => {
        Recognition.last.onerror?.({ error: 'network' })
        Recognition.last.onend?.()
      })
      expect(screen.getByRole('alert')).toHaveTextContent('ارتباط جستجوی صوتی برقرار نشد')
      fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
      act(() => {
        Recognition.last.onerror?.({ error: 'not-allowed' })
        Recognition.last.onend?.()
      })
      expect(screen.getByRole('alert')).toHaveTextContent('دسترسی به میکروفون داده نشد')
      fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
      act(() => {
        Recognition.last.onresult?.({ results: [[{ transcript: 'م' }]] })
        Recognition.last.onend?.()
      })
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
      expect(searched).not.toContain('م')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it.each([admin, staff])('hides account management from $role', async (user) => {
  serve({ 'GET /auth/me': ok(user) })
  renderApp('/users')
  expect(await screen.findByRole('heading', { name: 'عدم دسترسی' })).toBeVisible()
  expect(screen.queryByRole('link', { name: 'مدیریت کاربران' })).not.toBeInTheDocument()
})

it.each([
  { ...admin, role: 'super_admin' as const, permissions: [...admin.permissions, 'account:manage'] },
  developer,
])('creates and confirms account deletion as $role', async (user) => {
  let created: unknown
  let deleted: unknown
  let accounts = [
    { id: 2, username: 'ordinary', display_name: 'کاربر معمولی', role: 'staff', is_active: true },
  ]
  serve({
    'GET /auth/me': ok(user),
    'GET /users': () => ok(accounts),
    'POST /users': (config) => {
      created = JSON.parse(config.data as string)
      return ok()
    },
    'DELETE /users/2': (config) => {
      deleted = JSON.parse(config.data as string)
      accounts = []
      return ok({ outcome: 'deactivated' })
    },
  })
  const { queryClient } = renderApp('/users')
  fireEvent.click(await screen.findByRole('button', { name: 'ایجاد ادمین' }))
  for (const [label, value] of [
    ['نام کاربری', 'newadmin'],
    ['نام نمایشی', 'مدیر جدید'],
    ['رمز عبور موقت', 'Temporary123'],
    ['تکرار رمز عبور موقت', 'Temporary123'],
  ])
    fireEvent.change(screen.getByLabelText(label!), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'ثبت حساب' }))
  await screen.findByText('حساب ایجاد شد؛ رمز موقت باید در اولین ورود تغییر کند.')
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0)
  expect(created).toEqual({
    username: 'newadmin',
    display_name: 'مدیر جدید',
    role: 'admin',
    password: 'Temporary123',
    password_confirmation: 'Temporary123',
  })
  fireEvent.click(screen.getByRole('button', { name: 'حذف حساب ordinary' }))
  expect(deleted).toBeUndefined()
  fireEvent.click(screen.getByRole('button', { name: 'تأیید حذف حساب' }))
  await screen.findByText('حساب به دلیل داشتن سابقه غیرفعال شد؛ سابقه آن حفظ شده است.')
  expect(deleted).toEqual({ confirmed: true })
})

it('keeps account role buttons mutually exclusive and updates the form heading', async () => {
  serve({ 'GET /auth/me': ok(developer), 'GET /users': ok([]) })
  renderApp('/users')
  const adminButton = await screen.findByRole('button', { name: 'ایجاد ادمین' })
  const staffButton = screen.getByRole('button', { name: 'ایجاد کاربر معمولی' })
  for (const [selected, other, title] of [
    [adminButton, staffButton, 'ایجاد ادمین'],
    [staffButton, adminButton, 'ایجاد کاربر معمولی'],
    [adminButton, staffButton, 'ایجاد ادمین'],
  ] as const) {
    fireEvent.click(selected)
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    expect(other).toHaveAttribute('aria-pressed', 'false')
    expect(selected).toHaveClass('primary-button')
    expect(other).toHaveClass('secondary-button')
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByLabelText('رمز عبور موقت')).toHaveValue('')
  }
})

it('keeps failed account credentials out of query/mutation caches', async () => {
  serve({
    'GET /auth/me': ok(developer),
    'GET /users': ok([]),
    'POST /users': { status: 422, data: { detail: { code: 'weak_password' } } },
  })
  const { queryClient } = renderApp('/users')
  fireEvent.click(await screen.findByRole('button', { name: 'ایجاد کاربر معمولی' }))
  for (const [label, value] of [
    ['نام کاربری', 'newstaff'],
    ['نام نمایشی', 'کاربر'],
    ['رمز عبور موقت', 'PrivateTemporary123'],
    ['تکرار رمز عبور موقت', 'PrivateTemporary123'],
  ]) {
    fireEvent.change(screen.getByLabelText(label!), { target: { value } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'ثبت حساب' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('رمز عبور باید حداقل')
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'انصراف' }))
  expect(screen.queryByLabelText('رمز عبور موقت')).not.toBeInTheDocument()
  expect(
    JSON.stringify(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    ),
  ).not.toContain('PrivateTemporary123')
})
