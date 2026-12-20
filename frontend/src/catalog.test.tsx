import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { faPrice } from './format'
import { renderApp } from './test/render'
import { admin, serve, type Reply } from './test/server'

const ok = (data?: unknown): Reply => ({ status: 200, data })
const milk = { id: 1, name: 'شیر', image: null, retail_price: 52000, wholesale_price: 48000 }
const yogurt = {
  id: 2,
  name: 'ماست',
  image: '/api/media/0123456789abcdef0123456789abcdef.webp',
  retail_price: 38000,
  wholesale_price: null,
}

describe('کاتالوگ مشتریان', () => {
  it('بدون ورود، محصولات را با قیمت نشان می‌دهد و جستجو و صفحه بعد دارد', async () => {
    const requests: unknown[] = []
    const calls = serve({
      'GET /public/products': (config) => {
        const params = config.params as { q?: string; cursor?: string }
        requests.push({ ...params })
        if (params.q) return ok({ items: [milk], next_cursor: null })
        return params.cursor
          ? ok({ items: [yogurt], next_cursor: null })
          : ok({ items: [milk], next_cursor: 'next-page' })
      },
    })
    const { container } = renderApp('/catalog')

    const card = (await screen.findByRole('heading', { name: 'شیر', level: 2 })).closest('li')!
    expect(within(card).getByText(faPrice(52000))).toBeInTheDocument()
    expect(within(card).getByText(faPrice(48000))).toBeInTheDocument()
    expect(document.title).toBe('کاتالوگ محصولات')
    expect(screen.getByRole('img', { name: 'آذین شاپ' })).toHaveAttribute(
      'src',
      '/images/catalog/catalog-logo.svg',
    )

    fireEvent.click(screen.getByRole('button', { name: 'نمایش بیشتر' }))
    const other = (await screen.findByRole('heading', { name: 'ماست', level: 2 })).closest('li')!
    expect(within(other).getByText(faPrice(38000))).toBeInTheDocument()
    // No wholesale price: the line is left out, with no empty value shown (D171).
    expect(within(other).queryByText('عمده')).not.toBeInTheDocument()
    expect(within(other).queryByText('—')).not.toBeInTheDocument()
    expect(other.querySelector('img')).toHaveAttribute('src', yogurt.image)
    expect(card.querySelector('img')).toBeNull()

    fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی محصول' }), {
      target: { value: ' شیر تازه ' },
    })
    await waitFor(() => expect(screen.queryByText('ماست')).not.toBeInTheDocument())
    expect(requests).toEqual([{}, { cursor: 'next-page' }, { q: 'شیر تازه' }])

    // A visitor has no account: no session is looked up, and nothing leads into the app (D88).
    expect(calls.every((call) => call === 'GET /public/products')).toBe(true)
    expect(container.querySelector('nav')).toBeNull()
    // Public shop contacts are allowed; account/internal navigation stays absent.
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم')}`,
      'tel:+982155594721',
      'tel:+989358092609',
      'tel:+989123042617',
      'https://www.instagram.com/kharazi.azzin',
      'https://ble.ir/kharazi_azin',
    ])
    for (const link of links.filter((link) => link.getAttribute('href')?.startsWith('https://'))) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      expect(link).toHaveAccessibleName(/باز شدن در برگه جدید/)
    }
    expect(screen.getByRole('link', { name: /صفحه اینستاگرام/ })).toHaveTextContent(
      'صفحه اینستاگرام',
    )
    expect(screen.queryByText('@kharazi.azzin', { exact: true })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'جستجوی صوتی' })).not.toBeInTheDocument()
  })

  it('اطلاعات تماس را بدون کلیک در هدر نشان می‌دهد و راهنمای تومان زیر جستجو است', async () => {
    serve({ 'GET /public/products': ok({ items: [milk], next_cursor: null }) })
    renderApp('/catalog')
    await screen.findByRole('heading', { name: 'شیر', level: 2 })
    const title = screen.getByRole('heading', { name: 'فروشگاه آنلاین خرازی آذین', level: 2 })
    expect(title.closest('header')).not.toBeNull()
    expect(document.querySelector('details, summary')).toBeNull()
    expect(screen.queryByText('درباره و تماس')).not.toBeInTheDocument()
    expect(screen.getByText(/خرازی آذین \| فروش انواع دکمه/)).toBeVisible()
    expect(
      screen.getAllByText('بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم', { exact: true }),
    ).toHaveLength(1)
    const numbers = [
      ['۰۲۱-۵۵۵۹۴۷۲۱', 'tel:+982155594721'],
      ['۰۹۳۵۸۰۹۲۶۰۹', 'tel:+989358092609'],
      ['۰۹۱۲۳۰۴۲۶۱۷', 'tel:+989123042617'],
    ] as const
    for (const [display, href] of numbers) {
      const link = screen.getByRole('link', { name: `تماس با شماره ${display}` })
      expect(link).toHaveAttribute('href', href)
      expect(link).toHaveTextContent(display)
      expect(link).toBeVisible()
    }
    const priceNote = screen.getByText('قیمت محصولات به تومان می‌باشد', { exact: true })
    const search = screen.getByRole('searchbox')
    expect(search).toHaveAttribute('aria-describedby', priceNote.id)
    expect(
      search.compareDocumentPosition(priceNote) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('وقتی کاتالوگ خاموش است فقط یک پیام کوتاه نشان می‌دهد', async () => {
    serve({
      'GET /public/products': { status: 404, data: { detail: { code: 'catalog_unavailable' } } },
    })
    const { container } = renderApp('/catalog')

    expect(await screen.findByText('کاتالوگ در حال حاضر در دسترس نیست.')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(container.querySelector('a, nav, form, input')).toBeNull()
  })

  it('نبودِ نتیجه و خطای بارگذاری را جدا نشان می‌دهد', async () => {
    const replies: Reply[] = [{ status: 500 }, ok({ items: [], next_cursor: null })]
    serve({ 'GET /public/products': () => replies.shift() ?? ok({ items: [], next_cursor: null }) })
    renderApp('/catalog')

    expect(await screen.findByRole('alert')).toHaveTextContent('فهرست محصولات بارگذاری نشد.')
    fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }))
    expect(await screen.findByText('هنوز محصولی برای نمایش وجود ندارد.')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'پنیر تازه' } })
    expect(await screen.findByText('محصولی با این جستجو پیدا نشد.')).toBeInTheDocument()
  })
})

describe('تنظیمات', () => {
  const me = { 'GET /auth/me': ok(admin) }
  const catalogSwitch = () => screen.findByRole('switch', { name: 'کاتالوگ مشتریان' })

  it('کاتالوگ را روشن و خاموش می‌کند و بدون نشانی عمومی کد QR نمی‌سازد', async () => {
    const bodies: unknown[] = []
    serve({
      ...me,
      'GET /settings': ok({ catalog_enabled: false, catalog_url: null }),
      'PATCH /settings': (config) => {
        const body = JSON.parse(config.data as string) as { catalog_enabled: boolean }
        bodies.push(body)
        return ok({ catalog_enabled: body.catalog_enabled, catalog_url: null })
      },
    })
    renderApp('/settings')

    expect(await catalogSwitch()).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('note')).toHaveTextContent('PUBLIC_APP_URL')
    expect(screen.queryByRole('img', { name: 'کد QR کاتالوگ' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'دریافت PNG' })).not.toBeInTheDocument()

    fireEvent.click(await catalogSwitch())
    await waitFor(async () => expect(await catalogSwitch()).toHaveAttribute('aria-checked', 'true'))
    fireEvent.click(await catalogSwitch())
    await waitFor(async () =>
      expect(await catalogSwitch()).toHaveAttribute('aria-checked', 'false'),
    )
    expect(bodies).toEqual([{ catalog_enabled: true }, { catalog_enabled: false }])
  })

  it('نشانی و کد QR کاتالوگ را نشان می‌دهد و فایل SVG می‌دهد', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['png-test-double'], { type: 'image/png' }))
    })
    const saved: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      saved.push(blob)
      return 'blob:qr'
    })
    URL.revokeObjectURL = vi.fn()
    serve({
      ...me,
      'GET /settings': ok({ catalog_enabled: true, catalog_url: 'https://shop.example/catalog' }),
    })
    renderApp('/settings')

    expect(await catalogSwitch()).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('link', { name: 'https://shop.example/catalog' })).toHaveAttribute(
      'href',
      'https://shop.example/catalog',
    )
    const code = screen.getByRole('img', { name: 'کد QR کاتالوگ' })
    // A square grid with the scanner's white margin around it.
    const [, , width, height] = code.getAttribute('viewBox')!.split(' ').map(Number)
    expect(width).toBe(height)
    expect(width).toBeGreaterThanOrEqual(21 + 8)
    const drawn = code.querySelector('path')!.getAttribute('d')!
    expect(drawn).toMatch(/^M4 4h1v1h-1z/) // the corner marker starts right after the margin

    const svg = await screen.findByRole('link', { name: 'دریافت SVG' })
    expect(svg).toHaveAttribute('download', 'catalog-qr.svg')
    expect(svg).toHaveAttribute('href', 'blob:qr')
    expect(screen.getByRole('link', { name: 'دریافت PNG' })).toHaveAttribute(
      'download',
      'catalog-qr.png',
    )
    expect(saved[1]!.type).toBe('image/png')
    expect(saved[0]!.type).toBe('image/svg+xml')
    expect(saved[0]!.size).toBeGreaterThan(drawn.length)
  })

  it('اگر ذخیره نشود پیام می‌دهد و کلید سر جایش می‌ماند', async () => {
    serve({
      ...me,
      'GET /settings': ok({ catalog_enabled: false, catalog_url: null }),
      'PATCH /settings': { status: 500 },
    })
    renderApp('/settings')

    fireEvent.click(await catalogSwitch())
    expect(await screen.findByRole('alert')).toHaveTextContent('تغییر ذخیره نشد.')
    expect(await catalogSwitch()).toHaveAttribute('aria-checked', 'false')
  })

  it('اگر ساخت PNG ممکن نباشد خطای روشن دارد و SVG همچنان آماده است', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:svg')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    serve({
      ...me,
      'GET /settings': ok({ catalog_enabled: true, catalog_url: 'https://shop.example/catalog' }),
    })
    renderApp('/settings')
    expect(await screen.findByText('ساخت PNG انجام نشد.', { exact: false })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'دریافت PNG' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'دریافت SVG' })).toHaveAttribute('href', 'blob:svg')
  })
})
