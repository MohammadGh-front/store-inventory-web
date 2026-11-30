import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from './App'
import { AuthProvider } from './AuthProvider'
import { pages } from './navigation'
import { admin, serve } from './test/server'
import { setMediaQueryMatches } from './test/setup'
import { themeColors } from './theme'

async function renderApp(path = '/') {
  serve({ 'GET /auth/me': { status: 200, data: admin } })
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </StrictMode>,
  )
  // The shell appears once the signed-in account has loaded.
  await screen.findByRole('main')
  // The title is set just after the page renders; wait until it has left the loading state.
  await waitFor(() => expect(document.title).not.toContain('در حال بارگذاری'))
  return view
}

// Pages with real content; the rest still show the under-construction notice.
const implemented = ['/', '/profile', '/change-password']

describe('پوسته برنامه', () => {
  it('داشبورد را در مسیر اصلی نمایش می‌دهد', async () => {
    await renderApp()
    expect(screen.getByRole('heading', { name: 'داشبورد', level: 1 })).toBeInTheDocument()
    expect(document.title).toBe('داشبورد | موجودی فروشگاه')
    expect(
      screen.getByText('پس از اتصال داده‌ها، آخرین تغییرات کالاها اینجا نمایش داده می‌شود.'),
    ).toBeInTheDocument()
  })

  it('انتخاب حالت تاریک را ذخیره می‌کند', async () => {
    await renderApp()
    const toggle = screen.getByRole('button', { name: 'حالت تاریک' })
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveClass('dark')
    expect(window.localStorage.getItem('store-inventory-theme')).toBe('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      themeColors.dark,
    )
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(window.localStorage.getItem('store-inventory-theme')).toBe('light')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      themeColors.light,
    )
  })

  it('منو را با مدیریت تمرکز باز می‌کند و با Escape می‌بندد', async () => {
    const { container } = await renderApp()
    const trigger = screen.getByRole('button', { name: 'باز کردن منوی کاربری' })
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'منوی کاربری' })
    const close = within(dialog).getByRole('button', { name: 'بستن منوی کاربری' })
    const last = within(dialog).getByRole('button', { name: 'خروج' })
    expect(close).toHaveFocus()
    expect(document.body).toHaveClass('overflow-hidden')
    expect(container.querySelector('[inert]')).toHaveAttribute('aria-hidden', 'true')
    expect(last).toBeEnabled()
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(last).toHaveFocus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(document.body).not.toHaveClass('overflow-hidden')
    expect(container.querySelector('[inert]')).toBeNull()
  })

  it('منو پس از انتخاب مسیر بسته می‌شود', async () => {
    await renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن منوی کاربری' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'پروفایل' }))
    expect(screen.getByRole('button', { name: 'باز کردن منوی کاربری' })).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'پروفایل', level: 1 })).toBeInTheDocument()
  })

  it('منو را در نمای دسکتاپ می‌بندد و تمرکز را به محتوای اصلی می‌برد', async () => {
    const { container } = await renderApp()
    const trigger = screen.getByRole('button', { name: 'باز کردن منوی کاربری' })
    fireEvent.click(trigger)
    act(() => setMediaQueryMatches('(min-width: 1024px)', false))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    act(() => setMediaQueryMatches('(min-width: 1024px)', true))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(document.body).not.toHaveClass('overflow-hidden')
    expect(container.querySelector('[inert]')).toBeNull()
  })

  it('بستن منو با دکمه تمرکز را به بازکننده برمی‌گرداند', async () => {
    await renderApp()
    const trigger = screen.getByRole('button', { name: 'باز کردن منوی کاربری' })
    fireEvent.click(trigger)
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'بستن منوی کاربری' }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('پیوند فعال پس از تغییر مسیر جابه‌جا می‌شود', async () => {
    await renderApp()
    const nav = within(screen.getByRole('navigation', { name: 'ناوبری پایین' }))
    const dashboard = nav.getByRole('link', { name: 'داشبورد' })
    const products = nav.getByRole('link', { name: 'کالاها' })
    expect(dashboard).toHaveAttribute('aria-current', 'page')
    for (const link of nav.getAllByRole('link').filter((link) => link !== dashboard)) {
      expect(link).not.toHaveAttribute('aria-current')
    }
    fireEvent.click(products)
    expect(products).toHaveAttribute('aria-current', 'page')
    for (const link of nav.getAllByRole('link').filter((link) => link !== products)) {
      expect(link).not.toHaveAttribute('aria-current')
    }
  })

  it('مقادیر ناموجود را با متن قابل خواندن برای صفحه‌خوان نمایش می‌دهد', async () => {
    await renderApp()
    const summary = within(screen.getByRole('region', { name: 'خلاصه موجودی' }))
    const values = summary.getAllByRole('definition')
    expect(values).toHaveLength(4)
    for (const value of values) {
      expect(value).not.toHaveAttribute('aria-label')
      expect(within(value).getByText('—')).toHaveAttribute('aria-hidden', 'true')
      expect(within(value).getByText('داده‌ای موجود نیست')).toHaveClass('sr-only')
    }
  })

  it.each(pages.filter((page) => !implemented.includes(page.path)))(
    'مسیر $path را نمایش می‌دهد',
    async ({ path, title }) => {
      await renderApp(path)
      expect(screen.getByRole('heading', { name: title, level: 1 })).toBeInTheDocument()
      expect(screen.getByText('صفحه در حال ساخت است')).toBeInTheDocument()
      expect(document.title).toBe(`${title} | موجودی فروشگاه`)
    },
  )

  it('مسیر ناشناخته را با پیوند بازگشت نمایش می‌دهد', async () => {
    await renderApp('/missing')
    expect(screen.getByRole('heading', { name: 'صفحه پیدا نشد', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'بازگشت به داشبورد' })).toHaveAttribute('href', '/')
  })
})
