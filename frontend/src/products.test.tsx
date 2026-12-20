import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AuthProvider } from './AuthProvider'
import { DateField } from './components/DateField'
import { faDate, faPrice, onlyDigits } from './format'
import { todayJalali } from './jalali'
import type { HistoryEntry, Product } from './products'
import { renderApp } from './test/render'
import { admin, serve, staff, type Reply } from './test/server'

const milk: Product = {
  id: 1,
  name: 'شیر کم چرب',
  code: '1201',
  supplier: 'پخش البرز',
  purchase_price: 40000,
  purchase_price_date: '1405/08/01',
  retail_price: 52000,
  wholesale_price: null,
  image: null,
  version: 3,
  created_at: '2026-11-01T08:00:00+00:00',
  updated_at: '2026-11-06T08:00:00+00:00',
}
const yogurt: Product = { ...milk, id: 2, name: 'ماست', code: null, supplier: null }

/** What the API sends an account that may not see Code and Supplier. */
function forStaff(product: Product): Product {
  const visible = { ...product }
  delete visible.code
  delete visible.supplier
  return visible
}

const ok = (data?: unknown): Reply => ({ status: 200, data })
const error = (status: number, code: string): Reply => ({ status, data: { detail: { code } } })
const me = (user: typeof admin) => ({ 'GET /auth/me': ok(user) })
const list = (...items: Product[]) => ok({ items, next_cursor: null })

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

beforeEach(() => {
  // jsdom has no object URLs; the form uses them to preview a chosen image.
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

describe('قالب‌بندی', () => {
  it('قیمت و تاریخ را با ارقام فارسی نشان می‌دهد', () => {
    expect(faPrice(52000)).toBe('۵۲٬۰۰۰')
    expect(faPrice(1250000)).toBe('۱٬۲۵۰٬۰۰۰')
    expect(faPrice(null)).toBe('—')
    expect(faDate('1405/08/15')).toBe('۱۴۰۵/۰۸/۱۵')
    expect(faDate(null)).toBe('—')
    expect(onlyDigits('۵۲٬۰۰۰ تومان')).toBe('52000')
    expect(onlyDigits('٤٥a6')).toBe('456')
  })
})

describe('فهرست محصولات', () => {
  it('محصولات را بدون کد برای کارمند نشان می‌دهد و صفحه بعد را بارگذاری می‌کند', async () => {
    const cursors: unknown[] = []
    serve({
      ...me(staff),
      'GET /products': (config) => {
        const cursor = (config.params as { cursor?: string } | undefined)?.cursor
        cursors.push(cursor)
        return cursor
          ? ok({ items: [forStaff(yogurt)], next_cursor: null })
          : ok({ items: [forStaff(milk)], next_cursor: 'next-page' })
      },
    })
    renderApp('/products')

    const row = (await screen.findByText('شیر کم چرب')).closest('li')!
    expect(within(row).getByText(faPrice(52000))).toBeInTheDocument()
    expect(within(row).getByText(faPrice(40000))).toBeInTheDocument()
    expect(within(row).getByText('—')).toBeInTheDocument() // wholesale price not entered
    expect(within(row).getByRole('link', { name: 'جزئیات شیر کم چرب' })).toHaveAttribute(
      'href',
      '/products/1',
    )
    expect(screen.queryByText('1201')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'نمایش بیشتر' }))

    expect(await screen.findByText('ماست')).toBeInTheDocument()
    expect(screen.getByText('شیر کم چرب')).toBeInTheDocument()
    expect(cursors).toEqual([undefined, 'next-page'])
    expect(screen.queryByRole('button', { name: 'نمایش بیشتر' })).not.toBeInTheDocument()
  })

  it('نشان کد را فقط برای مدیر و فقط برای محصول دارای کد نشان می‌دهد', async () => {
    serve({ ...me(admin), 'GET /products': list(milk, yogurt) })
    renderApp('/products')

    const row = (await screen.findByText('شیر کم چرب')).closest('li')!
    expect(within(row).getByText('1201')).toBeInTheDocument()
    const other = screen.getByText('ماست').closest('li')!
    expect(within(other).queryByText('کد', { exact: false })).not.toBeInTheDocument()
  })

  it('خروجی اکسل فهرست فعلی را با جستجوی فعلی دانلود می‌کند (D175)', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:export')
    URL.revokeObjectURL = vi.fn()
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download)
    })
    const requests: unknown[] = []
    serve({
      ...me(admin),
      'GET /products': list(milk),
      'GET /products/export': (config) => {
        requests.push(config.params)
        return ok('fake-xlsx-bytes')
      },
    })
    renderApp('/products?q=شیر%20کم')

    await screen.findByText('شیر کم چرب')
    fireEvent.click(screen.getByRole('button', { name: 'خروجی اکسل' }))

    await waitFor(() =>
      expect(clicked).toEqual([`products-${todayJalali().replaceAll('/', '-')}.xlsx`]),
    )
    expect(requests).toEqual([{ q: 'شیر کم' }])
  })

  it('فهرست خالی و خطای بارگذاری را نشان می‌دهد', async () => {
    const replies = [error(500, 'unknown_error'), list()]
    serve({ ...me(staff), 'GET /products': () => replies.shift() ?? list() })
    renderApp('/products')

    expect(await screen.findByRole('alert')).toHaveTextContent('فهرست محصولات بارگذاری نشد.')
    fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }))

    expect(await screen.findByText('هنوز محصولی ثبت نشده است.')).toBeInTheDocument()
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'افزودن محصول' }),
    ).toHaveAttribute('href', '/products/new')
  })

  it('داده‌های ذخیره‌شده را هنگام خروج پاک می‌کند', async () => {
    serve({
      ...me(admin),
      'GET /products': list(milk),
      'POST /auth/logout': { status: 204 },
    })
    const { queryClient } = renderApp('/products')
    await screen.findByText('1201')
    expect(queryClient.getQueryCache().getAll()).not.toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'خروج' }))

    // The next person on this browser must not be shown an Admin's cached Code values.
    await screen.findByRole('heading', { name: 'ورود', level: 1 })
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  })
})

describe('جستجوی محصول', () => {
  class FakeRecognition {
    static last: FakeRecognition
    lang = ''
    onresult: ((event: unknown) => void) | null = null
    onerror: ((event: unknown) => void) | null = null
    onend: (() => void) | null = null
    start = () => {
      FakeRecognition.last = this
    }
    abort = () => this.onend?.()
  }

  /** Every product whose name contains the search; records what was searched for. */
  function searchable(searches: unknown[], ...items: Product[]) {
    return (config: { params?: unknown }): Reply => {
      const q = (config.params as { q?: string }).q
      searches.push(q)
      return list(...items.filter((item) => item.name.includes(q ?? '')))
    }
  }

  const box = () => screen.getByRole('searchbox', { name: 'جستجوی محصول' })

  afterEach(() => vi.unstubAllGlobals())

  it('هنگام تایپ جستجو می‌کند و نبودِ نتیجه را از فهرست خالی جدا نشان می‌دهد', async () => {
    const searches: unknown[] = []
    serve({ ...me(staff), 'GET /products': searchable(searches, milk, yogurt) })
    renderApp('/products')
    await screen.findByText('ماست')
    expect(box()).toHaveAttribute('placeholder', 'نام یا قیمت محصول')
    // This browser has no speech recognition, so there is no microphone button (D92).
    expect(screen.queryByRole('button', { name: 'جستجوی صوتی' })).not.toBeInTheDocument()

    fireEvent.change(box(), { target: { value: 'ش' } })
    fireEvent.change(box(), { target: { value: ' شیر کم ' } })

    await waitFor(() => expect(screen.queryByText('ماست')).not.toBeInTheDocument())
    expect(screen.getByText('شیر کم چرب')).toBeInTheDocument()
    expect(searches).toEqual([undefined, 'شیر کم']) // one request, after the typing stopped

    fireEvent.change(box(), { target: { value: 'پنیر تازه' } })
    expect(await screen.findByText('محصولی با این جستجو پیدا نشد.')).toBeInTheDocument()
    expect(screen.queryByText('هنوز محصولی ثبت نشده است.')).not.toBeInTheDocument()

    // The «محصولات» link shows the whole list again and empties the box.
    fireEvent.click(screen.getAllByRole('link', { name: 'محصولات' })[0]!)
    expect(await screen.findByText('ماست')).toBeInTheDocument()
    expect(box()).toHaveValue('')
  })

  it('با دکمه بازگشت مرورگر، جستجوی قبلی را به کادر و فهرست برمی‌گرداند', async () => {
    function Back() {
      const navigate = useNavigate()
      return (
        <button type="button" onClick={() => void navigate(-1)}>
          بازگشت مرورگر
        </button>
      )
    }
    serve({ ...me(staff), 'GET /products': searchable([], milk, yogurt) })
    render(
      <MemoryRouter initialEntries={['/products']}>
        <QueryClientProvider client={new QueryClient()}>
          <AuthProvider>
            <Back />
            <App />
          </AuthProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await screen.findByText('ماست')
    fireEvent.change(box(), { target: { value: 'شیر کم' } })
    await waitFor(() => expect(screen.queryByText('ماست')).not.toBeInTheDocument())
    fireEvent.click(screen.getAllByRole('link', { name: 'محصولات' })[0]!)
    expect(await screen.findByText('ماست')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'بازگشت مرورگر' }))

    await waitFor(() => expect(box()).toHaveValue('شیر کم'))
    await waitFor(() => expect(screen.queryByText('ماست')).not.toBeInTheDocument())
    // The box and the address agree, so no delayed search undoes the step back.
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(box()).toHaveValue('شیر کم')
    expect(screen.queryByText('ماست')).not.toBeInTheDocument()
  })

  it('جستجوی نشانی صفحه را در کادر نشان می‌دهد و راهنمای مدیر کد را هم نام می‌برد', async () => {
    const searches: unknown[] = []
    serve({ ...me(admin), 'GET /products': searchable(searches, milk, yogurt) })
    renderApp('/products?q=شیر%20کم')

    expect(await screen.findByText('شیر کم چرب')).toBeInTheDocument()
    expect(box()).toHaveValue('شیر کم')
    expect(box()).toHaveAttribute('placeholder', 'نام، قیمت، کد یا تأمین‌کننده')
    expect(searches).toEqual(['شیر کم'])
  })

  it('گفتار را در کادر می‌نویسد و بی‌درنگ جستجو می‌کند', async () => {
    vi.stubGlobal('isSecureContext', true)
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    const searches: unknown[] = []
    serve({ ...me(staff), 'GET /products': searchable(searches, milk, yogurt) })
    renderApp('/products')
    await screen.findByText('ماست')

    fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
    expect(FakeRecognition.last.lang).toBe('fa-IR')
    expect(screen.getByRole('button', { name: 'توقف جستجوی صوتی' })).toBeInTheDocument()
    act(() => {
      FakeRecognition.last.onresult?.({ results: [[{ transcript: 'شیر کم' }]] })
      FakeRecognition.last.onend?.()
    })

    expect(box()).toHaveValue('شیر کم')
    await waitFor(() => expect(screen.queryByText('ماست')).not.toBeInTheDocument())
    expect(searches).toEqual([undefined, 'شیر کم'])
    expect(screen.getByRole('button', { name: 'جستجوی صوتی' })).toBeInTheDocument()

    // A long sentence is cut to what the search accepts, like typed text.
    fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
    act(() => {
      FakeRecognition.last.onresult?.({ results: [[{ transcript: 'ب '.repeat(75) }]] })
      FakeRecognition.last.onend?.()
    })
    expect(box()).toHaveValue('ب '.repeat(50))
    // The search itself is trimmed like typed text (D209).
    await waitFor(() => expect(searches.at(-1)).toBe('ب '.repeat(50).trim()))
  })

  it('اگر میکروفون اجازه نداشته باشد پیام می‌دهد و جستجوی متنی می‌ماند', async () => {
    vi.stubGlobal('isSecureContext', true)
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    serve({ ...me(staff), 'GET /products': searchable([], milk, yogurt) })
    renderApp('/products')
    await screen.findByText('ماست')

    fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
    act(() => {
      FakeRecognition.last.onerror?.({ error: 'not-allowed' })
      FakeRecognition.last.onend?.()
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      '⚠️ دسترسی به میکروفون داده نشد. لطفاً از جستجوی متنی استفاده کنید.',
    )
    fireEvent.change(box(), { target: { value: 'شیر کم' } })
    await waitFor(() => expect(screen.queryByText('ماست')).not.toBeInTheDocument())

    // A new attempt clears the old message; silence is not reported as a problem.
    fireEvent.click(screen.getByRole('button', { name: 'جستجوی صوتی' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    act(() => {
      FakeRecognition.last.onerror?.({ error: 'no-speech' })
      FakeRecognition.last.onend?.()
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('محصولات ناقص', () => {
  const noCode: Product = { ...milk, id: 2, name: 'ماست', code: null }
  const noSupplier: Product = { ...milk, id: 3, name: 'پنیر', supplier: null }
  const neither: Product = { ...milk, id: 4, name: 'دوغ', code: null, supplier: null }

  it('کمبود هر محصول را نشان می‌دهد و پس از تکمیل در فرم ویرایش به همین فهرست برمی‌گردد', async () => {
    let remaining = [noCode, neither]
    const bodies: unknown[] = []
    serve({
      ...me(admin),
      'GET /products/incomplete': () =>
        ok({ items: remaining, next_cursor: null, total: remaining.length }),
      'GET /products/2': ok(noCode),
      'PATCH /products/2': (config) => {
        bodies.push(JSON.parse(config.data as string))
        remaining = [neither]
        return ok({ ...noCode, code: '77', version: 4 })
      },
    })
    renderApp('/incomplete-products')

    expect(await screen.findByText('۲ محصول کد یا تأمین‌کننده ندارد.')).toBeInTheDocument()
    const row = screen.getByText('ماست').closest('li')!
    expect(within(row).getByText('بدون کد')).toBeInTheDocument()
    expect(within(row).queryByText('بدون تأمین‌کننده')).not.toBeInTheDocument()
    const other = screen.getByText('دوغ').closest('li')!
    expect(within(other).getByText('بدون کد')).toBeInTheDocument()
    expect(within(other).getByText('بدون تأمین‌کننده')).toBeInTheDocument()

    fireEvent.click(within(row).getByRole('link', { name: 'تکمیل ماست' }))
    expect(await screen.findByLabelText('نام محصول')).toHaveValue('ماست')
    expect(screen.getByRole('link', { name: 'بستن' })).toHaveAttribute(
      'href',
      '/incomplete-products',
    )
    fill('کد', '77')
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    expect(await screen.findByText('۱ محصول کد یا تأمین‌کننده ندارد.')).toBeInTheDocument()
    expect(screen.queryByText('ماست')).not.toBeInTheDocument()
    expect(bodies).toEqual([{ code: '77', version: 3 }])
  })

  it('صفحه بعد را بارگذاری می‌کند و فهرست خالی را با پیام نشان می‌دهد', async () => {
    let empty = false
    serve({
      ...me(admin),
      'GET /products/incomplete': (config) => {
        if (empty) return ok({ items: [], next_cursor: null, total: 0 })
        return (config.params as { cursor?: string }).cursor
          ? ok({ items: [noSupplier], next_cursor: null, total: 2 })
          : ok({ items: [noCode], next_cursor: 'next-page', total: 2 })
      },
    })
    const { queryClient } = renderApp('/incomplete-products')

    await screen.findByText('ماست')
    fireEvent.click(screen.getByRole('button', { name: 'نمایش بیشتر' }))
    const row = (await screen.findByText('پنیر')).closest('li')!
    expect(within(row).getByText('بدون تأمین‌کننده')).toBeInTheDocument()
    expect(screen.getByText('۲ محصول کد یا تأمین‌کننده ندارد.')).toBeInTheDocument()

    empty = true
    await act(() => queryClient.resetQueries())
    expect(await screen.findByText('همه محصولات کد و تأمین‌کننده دارند.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /تکمیل/ })).not.toBeInTheDocument()
  })

  it('خروجی اکسل محصولات ناقص را دانلود می‌کند (D175)', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:export')
    URL.revokeObjectURL = vi.fn()
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download)
    })
    let exported = false
    serve({
      ...me(admin),
      'GET /products/incomplete': () => ok({ items: [noCode], next_cursor: null, total: 1 }),
      'GET /products/incomplete/export': () => {
        exported = true
        return ok('fake-xlsx-bytes')
      },
    })
    renderApp('/incomplete-products')

    await screen.findByText('ماست')
    fireEvent.click(screen.getByRole('button', { name: 'خروجی اکسل' }))

    await waitFor(() =>
      expect(clicked).toEqual([`incomplete-products-${todayJalali().replaceAll('/', '-')}.xlsx`]),
    )
    expect(exported).toBe(true)
  })
})

describe('جزئیات محصول', () => {
  const history: HistoryEntry[] = [
    {
      id: 3,
      action: 'restored',
      field: null,
      old_value: null,
      new_value: null,
      actor: null,
      created_at: '2026-11-06T08:00:00+00:00',
    },
    {
      id: 2,
      action: 'updated',
      field: 'retail_price',
      old_value: '50000',
      new_value: '52000',
      actor: 'علی رضایی',
      created_at: '2026-11-05T08:00:00+00:00',
    },
    {
      id: 1,
      action: 'created',
      field: null,
      old_value: null,
      new_value: null,
      actor: 'محمد',
      created_at: '2026-11-01T08:00:00+00:00',
    },
  ]

  it('قیمت‌ها، تاریخ‌ها و تاریخچه را بدون کد و تأمین‌کننده برای کارمند نشان می‌دهد', async () => {
    serve({
      ...me(staff),
      'GET /products/1': ok(forStaff(milk)),
      'GET /products/1/history': ok(history),
    })
    renderApp('/products/1')

    expect(await screen.findByRole('heading', { name: 'شیر کم چرب', level: 1 })).toBeVisible()
    expect(document.title).toBe('جزئیات محصول | آذین شاپ')
    expect(screen.getByText(faPrice(52000))).toBeInTheDocument()
    expect(screen.queryByText('۱۴۰۵/۰۸/۱۵')).not.toBeInTheDocument()
    expect(screen.getByText('بدون تصویر')).toBeInTheDocument()
    expect(screen.queryByText('کد')).not.toBeInTheDocument()
    expect(screen.queryByText('تأمین‌کننده')).not.toBeInTheDocument()

    const entries = within(await screen.findByRole('list')).getAllByRole('listitem')
    expect(entries.map((entry) => entry.querySelector('p')?.textContent)).toEqual([
      'محصول بازیابی شد.',
      `قیمت تک: از ${faPrice(50000)} به ${faPrice(52000)}`,
      'محصول ثبت شد.',
    ])
    expect(entries[0]).toHaveTextContent('توسعه‌دهنده')
    expect(entries[1]).toHaveTextContent('علی رضایی')
  })

  it('کد و تأمین‌کننده را برای مدیر نشان می‌دهد', async () => {
    serve({ ...me(admin), 'GET /products/1': ok(milk), 'GET /products/1/history': ok([]) })
    renderApp('/products/1')

    await screen.findByRole('heading', { name: 'شیر کم چرب', level: 1 })
    expect(screen.getByText('1201')).toBeInTheDocument()
    expect(screen.getByText('پخش البرز')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ویرایش' })).toHaveAttribute('href', '/products/1/edit')
  })

  it('حذف را پس از تأیید انجام می‌دهد و به فهرست برمی‌گردد', async () => {
    const calls = serve({
      ...me(staff),
      'GET /products/1': ok(forStaff(milk)),
      'GET /products/1/history': ok([]),
      'DELETE /products/1': { status: 204 },
      'GET /products': list(),
    })
    renderApp('/products/1')
    fireEvent.click(await screen.findByRole('button', { name: 'حذف' }))

    const confirm = within(screen.getByRole('group', { name: 'تأیید حذف' }))
    expect(calls).not.toContain('DELETE /products/1')
    fireEvent.click(confirm.getByRole('button', { name: 'انصراف' }))
    expect(screen.queryByRole('group', { name: 'تأیید حذف' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'حذف' }))
    fireEvent.click(screen.getByRole('button', { name: 'بله، حذف شود' }))

    expect(await screen.findByText('هنوز محصولی ثبت نشده است.')).toBeInTheDocument()
    expect(calls).toContain('DELETE /products/1')
    // The deleted product is not requested again on the way out.
    expect(calls.filter((call) => call.startsWith('GET /products/1'))).toEqual([
      'GET /products/1',
      'GET /products/1/history',
    ])
  })

  it('برای محصول حذف‌شده یا ناموجود پیام مناسب نشان می‌دهد', async () => {
    serve({ ...me(staff), 'GET /products/9': error(404, 'product_not_found') })
    renderApp('/products/9')

    expect(await screen.findByRole('heading', { name: 'محصول پیدا نشد', level: 1 })).toBeVisible()
  })
})

describe('افزودن محصول', () => {
  it('برای کارمند فیلد کد و تأمین‌کننده ندارد و فقط فیلدهای پرشده را می‌فرستد', async () => {
    const bodies: unknown[] = []
    serve({
      ...me(staff),
      'POST /products': (config) => {
        bodies.push(JSON.parse(config.data as string))
        return { status: 201, data: { ...forStaff(milk), id: 7 } }
      },
      'GET /products/7': ok({ ...forStaff(milk), id: 7 }),
      'GET /products/7/history': ok([]),
    })
    renderApp('/products/new')

    await screen.findByRole('heading', { name: 'افزودن محصول', level: 1 })
    expect(screen.getByTestId('desktop-sidebar')).toHaveClass('lg:flex')
    expect(screen.queryByLabelText('کد')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('تأمین‌کننده')).not.toBeInTheDocument()
    // A price that is not entered has no date field.
    expect(screen.queryByLabelText('تاریخ قیمت تک')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    expect(screen.getByText('نام محصول را وارد کنید.')).toBeInTheDocument()
    expect(screen.getByText('قیمت تک را وارد کنید.')).toBeInTheDocument()
    expect(screen.getByLabelText('نام محصول')).toHaveAttribute('aria-invalid', 'true')
    expect(bodies).toEqual([])

    fill('نام محصول', '  شیر کم چرب ')
    fill('قیمت تک', '۵۲٬۰۰۰')
    expect(screen.getByLabelText('قیمت تک')).toHaveValue(faPrice(52000))
    // A new price is dated today until the user picks another date.
    expect(screen.queryByLabelText('تاریخ قیمت تک')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    expect(await screen.findByRole('heading', { name: 'شیر کم چرب', level: 1 })).toBeVisible()
    expect(bodies).toEqual([{ name: 'شیر کم چرب', retail_price: 52000 }])
  })

  it('برای نام تکراری هشدار می‌دهد و با تأیید ذخیره می‌کند', async () => {
    const bodies: { confirm_duplicate_name?: boolean }[] = []
    serve({
      ...me(admin),
      'POST /products': (config) => {
        bodies.push(JSON.parse(config.data as string))
        return bodies.length === 1
          ? error(409, 'duplicate_name')
          : { status: 201, data: { ...milk, id: 8 } }
      },
      'GET /products/8': ok({ ...milk, id: 8 }),
      'GET /products/8/history': ok([]),
    })
    renderApp('/products/new')
    await screen.findByRole('heading', { name: 'افزودن محصول', level: 1 })

    fill('نام محصول', 'شیر کم چرب')
    fill('کد', '1201')
    fill('تأمین‌کننده', 'پخش البرز')
    fill('قیمت تک', '52000')
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'محصول دیگری با همین نام ثبت شده است.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره با همین نام' }))

    await screen.findByRole('heading', { name: 'شیر کم چرب', level: 1 })
    const sent = { name: 'شیر کم چرب', code: '1201', supplier: 'پخش البرز', retail_price: 52000 }
    expect(bodies).toEqual([sent, { ...sent, confirm_duplicate_name: true }])
  })
})

describe('ویرایش محصول', () => {
  it('کد آزاد، دوربین مستقل و فقط تاریخ خرید دارد', async () => {
    const bodies: unknown[] = []
    serve({
      ...me(admin),
      'GET /products/1': ok(milk),
      'GET /products/1/history': ok([]),
      'PATCH /products/1': (config) => {
        bodies.push(JSON.parse(config.data as string))
        return ok({ ...milk, code: '001-آذین/Ab#%', version: 4 })
      },
    })
    renderApp('/products/1/edit')
    const code = await screen.findByLabelText('کد')
    expect(code).not.toHaveAttribute('inputmode', 'numeric')
    fill('کد', '001-آذین/Ab#%')
    expect(code).toHaveValue('001-آذین/Ab#%')
    expect(screen.getByLabelText('تاریخ قیمت خرید')).toBeVisible()
    expect(screen.queryByLabelText('تاریخ قیمت تک')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('تاریخ قیمت عمده')).not.toBeInTheDocument()
    const camera = screen.getByLabelText('گرفتن عکس')
    expect(camera).toHaveAttribute('type', 'file')
    expect(camera).toHaveAttribute('accept', 'image/*')
    expect(camera).toHaveAttribute('capture', 'environment')
    expect(screen.getByLabelText('انتخاب تصویر')).not.toHaveAttribute('capture')
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
    await screen.findByRole('heading', { name: milk.name, level: 1 })
    expect(bodies).toEqual([{ code: '001-آذین/Ab#%', version: 3 }])
  })

  it('فقط تغییرها را همراه با نسخه می‌فرستد', async () => {
    const bodies: unknown[] = []
    serve({
      ...me(admin),
      'GET /products/1': ok(milk),
      'GET /products/1/history': ok([]),
      'PATCH /products/1': (config) => {
        bodies.push(JSON.parse(config.data as string))
        return ok({ ...milk, retail_price: 55000, version: 4 })
      },
    })
    renderApp('/products/1/edit')

    expect(await screen.findByLabelText('نام محصول')).toHaveValue('شیر کم چرب')
    expect(screen.getByLabelText('کد')).toHaveValue('1201')
    expect(screen.getByLabelText('تأمین‌کننده')).toHaveValue('پخش البرز')
    expect(screen.getByLabelText('قیمت خرید – اختیاری')).toHaveValue(faPrice(40000))
    expect(screen.getByLabelText('قیمت عمده – اختیاری')).toHaveValue('')
    expect(screen.queryByLabelText('تاریخ قیمت تک')).not.toBeInTheDocument()

    fill('قیمت تک', '55000')
    // The changed price is dated today; the untouched purchase price keeps its date.
    expect(screen.getByLabelText('تاریخ قیمت خرید')).toHaveValue('۱۴۰۵/۰۸/۰۱')
    fill('قیمت خرید – اختیاری', '')
    expect(screen.queryByLabelText('تاریخ قیمت خرید')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    await screen.findByRole('heading', { name: 'شیر کم چرب', level: 1 })
    expect(bodies).toEqual([{ retail_price: 55000, purchase_price: null, version: 3 }])
  })

  it('هنگام تغییر هم‌زمان هشدار می‌دهد و با بارگذاری دوباره مقادیر تازه را نشان می‌دهد', async () => {
    let current = milk
    const calls = serve({
      ...me(staff),
      'GET /products/1': () => ok(forStaff(current)),
      'PATCH /products/1': error(409, 'version_conflict'),
    })
    renderApp('/products/1/edit')
    await screen.findByLabelText('نام محصول')

    fill('نام محصول', 'شیر پرچرب')
    current = { ...milk, retail_price: 60000, version: 4 } // someone else saves first
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'این محصول هم‌زمان توسط شخص دیگری تغییر کرده است.',
    )
    expect(screen.getByLabelText('نام محصول')).toHaveValue('شیر پرچرب') // nothing is lost yet
    fireEvent.click(screen.getByRole('button', { name: 'بارگذاری دوباره' }))

    await waitFor(() => expect(screen.getByLabelText('قیمت تک')).toHaveValue(faPrice(60000)))
    expect(screen.getByLabelText('نام محصول')).toHaveValue('شیر کم چرب')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(calls.filter((call) => call === 'PATCH /products/1')).toHaveLength(1)
  })

  it('تصویر بزرگ را نمی‌پذیرد و تصویر انتخاب‌شده را پس از ذخیره می‌فرستد', async () => {
    let uploaded: unknown
    const calls = serve({
      ...me(staff),
      'GET /products/1': ok(forStaff({ ...milk, image: '/api/media/old.webp' })),
      'GET /products/1/history': ok([]),
      'PUT /products/1/image': (config) => {
        uploaded = config.data
        return ok(forStaff(milk))
      },
    })
    renderApp('/products/1/edit')
    const input = await screen.findByLabelText('انتخاب تصویر')
    expect(screen.getByRole('img', { name: 'تصویر محصول' })).toHaveAttribute(
      'src',
      '/api/media/old.webp',
    )

    const huge = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [huge] } })
    expect(screen.getByText('حجم تصویر بیش از ۵ مگابایت است.')).toBeInTheDocument()

    const photo = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })
    fireEvent.change(input, { target: { files: [photo] } })
    expect(screen.queryByText('حجم تصویر بیش از ۵ مگابایت است.')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'تصویر محصول' })).toHaveAttribute('src', 'blob:preview')
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))

    await screen.findByRole('heading', { name: 'شیر کم چرب', level: 1 })
    expect(uploaded).toBe(photo)
    // Only the image changed, so the product itself is not saved again.
    expect(calls).not.toContain('PATCH /products/1')
  })
})

describe('انتخاب تاریخ', () => {
  it('تاریخ را با ارقام فارسی نشان می‌دهد و تاریخ انتخاب‌شده را برمی‌گرداند', () => {
    const onChange = vi.fn()
    render(
      <>
        <label htmlFor="date">تاریخ</label>
        <DateField id="date" value="1405/01/15" onChange={onChange} />
      </>,
    )
    const input = screen.getByLabelText('تاریخ')
    expect(input).toHaveValue('۱۴۰۵/۰۱/۱۵')
    expect(input).toHaveAttribute('inputmode', 'none') // picked from the calendar, not typed

    fireEvent.click(input)
    fireEvent.click(screen.getByText('۱۰'))
    // The calendar is positioned by script, which jsdom does not do, so find it by text.
    fireEvent.click(screen.getByText('تأیید'))

    expect(onChange).toHaveBeenCalledWith('1405/01/10')
  })
})
