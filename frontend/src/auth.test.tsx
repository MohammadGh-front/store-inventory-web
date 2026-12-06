import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp as renderAt } from './test/render'
import { admin, serve, signedOutRoutes, staff, type Reply } from './test/server'

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function submitLogin(username = 'ali', password = 'Passw0rd') {
  fill('نام کاربری', username)
  fill('رمز عبور', password)
  fireEvent.click(screen.getByRole('button', { name: 'ورود' }))
}

const error = (status: number, detail: object): Reply => ({ status, data: { detail } })

describe('ورود', () => {
  it('روی خطای موقت بررسی نشست، ورود دوباره نمی‌خواهد و امکان تلاش دوباره دارد', async () => {
    let restored = false
    serve({
      'GET /auth/me': () => (restored ? { status: 200, data: staff } : { status: 503 }),
      'GET /products': { status: 200, data: { items: [], next_cursor: null } },
    })
    renderAt('/products')
    expect(await screen.findByRole('heading', { name: 'ارتباط با سرور' })).toBeVisible()
    expect(screen.queryByLabelText('رمز عبور')).not.toBeInTheDocument()
    restored = true
    fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }))
    expect(await screen.findByRole('heading', { name: 'محصولات', level: 1 })).toBeVisible()
  })
  it('بازدیدکننده واردنشده را به صفحه ورود می‌برد و پس از ورود به همان صفحه برمی‌گرداند', async () => {
    let body: unknown
    serve({
      ...signedOutRoutes,
      'POST /auth/login': (config) => {
        body = JSON.parse(config.data as string)
        return { status: 200, data: staff }
      },
    })
    renderAt('/products')

    expect(await screen.findByRole('heading', { name: 'ورود', level: 1 })).toBeInTheDocument()
    // The title is set just after the page renders, so wait for it.
    await waitFor(() => expect(document.title).toBe('ورود | موجودی فروشگاه'))
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.getByLabelText('رمز عبور')).toHaveAttribute('type', 'password')

    submitLogin()

    expect(await screen.findByRole('heading', { name: 'محصولات', level: 1 })).toBeInTheDocument()
    expect(body).toEqual({ username: 'ali', password: 'Passw0rd' })
    expect(screen.getByRole('link', { name: 'پروفایل کاربر، علی رضایی' })).toBeInTheDocument()
  })

  it('برای نام کاربری یا رمز اشتباه یک پیام کلی نشان می‌دهد', async () => {
    serve({
      ...signedOutRoutes,
      'POST /auth/login': error(401, { code: 'invalid_credentials' }),
    })
    renderAt('/')
    await screen.findByRole('heading', { name: 'ورود' })

    submitLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent('نام کاربری یا رمز عبور اشتباه است.')
    expect(screen.getByRole('button', { name: 'ورود' })).toBeEnabled()
  })

  it('برای حساب قفل‌شده زمان باقی‌مانده را نشان می‌دهد', async () => {
    serve({
      ...signedOutRoutes,
      'POST /auth/login': error(423, { code: 'account_locked', retry_after_minutes: 12 }),
    })
    renderAt('/')
    await screen.findByRole('heading', { name: 'ورود' })

    submitLogin()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('قفل شده است')
    expect(alert).toHaveTextContent('۱۲ دقیقه دیگر')
  })

  it('خطای شبکه را جدا از خطای رمز نشان می‌دهد', async () => {
    serve(signedOutRoutes)
    renderAt('/')
    await screen.findByRole('heading', { name: 'ورود' })

    submitLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent('ارتباط با سرور برقرار نشد.')
  })
})

describe('دسترسی بر اساس نقش', () => {
  it('پیوندهای مدیریتی را از کارمند پنهان می‌کند', async () => {
    serve({ 'GET /auth/me': { status: 200, data: staff } })
    renderAt('/')
    await screen.findByRole('heading', { name: 'داشبورد', level: 1 })

    const bottom = within(screen.getByRole('navigation', { name: 'ناوبری پایین' }))
    expect(bottom.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'داشبورد',
      'محصولات',
    ])
    expect(screen.queryByRole('navigation', { name: 'مدیریت سیستم' })).not.toBeInTheDocument()
    for (const hidden of ['تنظیمات', 'محصولات ناقص', 'پشتیبان‌گیری', 'صف پیام‌های بله']) {
      expect(screen.queryByRole('link', { name: hidden })).not.toBeInTheDocument()
    }
    expect(screen.getAllByRole('link', { name: 'افزودن محصول' })).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'باز کردن منوی کاربری' }))
    const drawer = within(screen.getByRole('dialog'))
    expect(drawer.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'پروفایل',
      'تغییر رمز عبور',
    ])
  })

  it.each(['/settings', '/incomplete-products', '/backups', '/bale-outbox'])(
    'نشانی %s را برای کارمند با پیام عدم دسترسی نشان می‌دهد',
    async (path) => {
      serve({ 'GET /auth/me': { status: 200, data: staff } })
      renderAt(path)

      expect(await screen.findByText('شما به این بخش دسترسی ندارید')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'عدم دسترسی', level: 1 })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'بازگشت به داشبورد' })).toHaveAttribute('href', '/')
      await waitFor(() => expect(document.title).toBe('عدم دسترسی | موجودی فروشگاه'))
      expect(screen.queryByText('صفحه در حال ساخت است')).not.toBeInTheDocument()
    },
  )

  it('همه بخش‌ها را به مدیر نشان می‌دهد', async () => {
    serve({ 'GET /auth/me': { status: 200, data: admin } })
    renderAt('/backups')

    expect(
      await screen.findByRole('heading', { name: 'پشتیبان‌گیری', level: 1 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'مدیریت سیستم' })).toBeInTheDocument()
    const bottom = within(screen.getByRole('navigation', { name: 'ناوبری پایین' }))
    expect(bottom.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'داشبورد',
      'محصولات',
      'محصولات ناقص',
      'تنظیمات',
    ])
  })
})

describe('تغییر رمز عبور', () => {
  const temporary = { ...staff, must_change_password: true }

  it('تا تغییر رمز موقت هیچ بخش دیگری را نشان نمی‌دهد', async () => {
    let body: unknown
    serve({
      'GET /auth/me': { status: 200, data: temporary },
      'POST /auth/change-password': (config) => {
        body = JSON.parse(config.data as string)
        return { status: 204 }
      },
    })
    renderAt('/products')

    expect(
      await screen.findByText('برای ادامه باید رمز عبور موقت خود را تغییر دهید.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'محصولات' })).not.toBeInTheDocument()

    fill('رمز عبور موقت', 'Passw0rd')
    fill('رمز عبور جدید', 'Newpass123')
    fill('تکرار رمز عبور جدید', 'Different1')
    fireEvent.click(screen.getByRole('button', { name: 'تغییر رمز عبور' }))
    expect(screen.getByRole('alert')).toHaveTextContent('تکرار رمز عبور جدید با آن یکسان نیست.')
    expect(body).toBeUndefined()

    fill('تکرار رمز عبور جدید', 'Newpass123')
    fireEvent.click(screen.getByRole('button', { name: 'تغییر رمز عبور' }))

    // The page the user first asked for opens once the password is changed (D133).
    expect(await screen.findByRole('heading', { name: 'محصولات', level: 1 })).toBeInTheDocument()
    expect(body).toEqual({ current_password: 'Passw0rd', new_password: 'Newpass123' })
  })

  it('دلیل رد شدن رمز جدید را به فارسی نشان می‌دهد', async () => {
    const replies = [
      error(422, { code: 'weak_password', problems: ['too_short', 'needs_digit'] }),
      error(400, { code: 'invalid_current_password' }),
      { status: 204 },
    ]
    serve({
      'GET /auth/me': { status: 200, data: staff },
      'POST /auth/change-password': () => replies.shift() ?? { status: 204 },
    })
    renderAt('/change-password')
    await screen.findByRole('heading', { name: 'تغییر رمز عبور', level: 1 })
    expect(screen.getByRole('navigation', { name: 'ناوبری پایین' })).toBeInTheDocument()

    function attempt() {
      fill('رمز عبور فعلی', 'Passw0rd')
      fill('رمز عبور جدید', 'Newpass123')
      fill('تکرار رمز عبور جدید', 'Newpass123')
      fireEvent.click(screen.getByRole('button', { name: 'تغییر رمز عبور' }))
    }

    attempt()
    const weak = await screen.findByRole('alert')
    expect(
      within(weak)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['رمز عبور جدید باید حداقل ۸ نویسه باشد.', 'رمز عبور جدید باید عدد داشته باشد.'])

    attempt()
    expect(await screen.findByText('رمز عبور فعلی اشتباه است.')).toBeInTheDocument()

    attempt()
    expect(await screen.findByRole('status')).toHaveTextContent(
      'رمز عبور تغییر کرد. دستگاه‌های دیگر از حساب شما خارج شدند.',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('رمز عبور فعلی')).toHaveValue('')
  })
})

describe('پروفایل و خروج', () => {
  it('مشخصات حساب را فقط‌خواندنی نشان می‌دهد', async () => {
    serve({ 'GET /auth/me': { status: 200, data: staff } })
    renderAt('/profile')

    await screen.findByRole('heading', { name: 'پروفایل', level: 1 })
    const values = screen.getAllByRole('definition').map((item) => item.textContent)
    expect(values).toEqual(['علی رضایی', 'ali', 'کارمند'])
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('پس از خروج صفحه ورود را نشان می‌دهد و ورود بعدی به داشبورد می‌رود', async () => {
    const calls = serve({
      'GET /auth/me': { status: 200, data: admin },
      'POST /auth/logout': { status: 204 },
      'POST /auth/login': { status: 200, data: staff },
    })
    renderAt('/backups')
    await screen.findByRole('heading', { name: 'پشتیبان‌گیری', level: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'خروج' }))

    expect(await screen.findByRole('heading', { name: 'ورود', level: 1 })).toBeInTheDocument()
    expect(calls).toContain('POST /auth/logout')

    // Another person signing in must not be sent to the previous user's page.
    submitLogin()
    expect(await screen.findByRole('heading', { name: 'داشبورد', level: 1 })).toBeInTheDocument()
  })

  it('پایان نشست را با بازگشت به صفحه ورود نشان می‌دهد', async () => {
    serve(signedOutRoutes)
    renderAt('/backups')

    expect(await screen.findByRole('heading', { name: 'ورود', level: 1 })).toBeInTheDocument()
    expect(screen.queryByText('پشتیبان‌گیری')).not.toBeInTheDocument()
  })
})
