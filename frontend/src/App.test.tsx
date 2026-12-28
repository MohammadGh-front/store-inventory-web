import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp as renderRoute } from './test/render'
import { admin, serve } from './test/server'
import { setMediaQueryMatches } from './test/setup'
import { themeColors } from './theme'

async function renderApp(path = '/') {
  serve({ 'GET /auth/me': { status: 200, data: admin } })
  const view = renderRoute(path, { strict: true })
  // The shell appears once the signed-in account has loaded.
  await screen.findByRole('main')
  // The title is set just after the page renders; wait until it has left the loading state.
  await waitFor(() => expect(document.title).not.toContain('در حال بارگذاری'))
  return view
}

describe('پوسته برنامه', () => {
  it('داشبورد را در مسیر اصلی نمایش می‌دهد', async () => {
    await renderApp()
    expect(screen.getByRole('heading', { name: 'داشبورد', level: 1 })).toBeInTheDocument()
    expect(document.title).toBe('داشبورد | آذین شاپ')
    expect(screen.getByRole('link', { name: 'آذین شاپ، داشبورد' })).toHaveTextContent('آذین شاپ')
    expect(screen.queryByText(/موجودی فروشگاه/)).not.toBeInTheDocument()
    expect(await screen.findByText('هنوز تغییری ثبت نشده است.')).toBeInTheDocument()
    expect(screen.getByText('۴۲')).toBeInTheDocument()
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
    expect(screen.getByRole('main')).toHaveFocus()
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
    const products = nav.getByRole('link', { name: 'محصولات' })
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

  it('مقادیر واقعی را با رقم فارسی نمایش می‌دهد', async () => {
    await renderApp()
    await screen.findByText('۴۲')
    const summary = within(screen.getByRole('region', { name: 'خلاصه موجودی' }))
    const values = summary.getAllByRole('definition')
    expect(values).toHaveLength(3)
    expect(values.map((value) => value.textContent)).toEqual(['۴۲', '۳', '۵'])
  })

  it('مسیر ناشناخته را با پیوند بازگشت نمایش می‌دهد', async () => {
    await renderApp('/missing')
    expect(screen.getByRole('heading', { name: 'صفحه پیدا نشد', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'بازگشت به داشبورد' })).toHaveAttribute('href', '/')
  })

  it('در بخش آخرین تغییرات فقط ۵ تغییر پایانی را نمایش می‌دهد و تغییرات امروز را حفظ می‌کند', async () => {
    const changes = Array.from({ length: 7 }, (_, index) => ({
      id: 7 - index,
      product_name: `محصول ${index + 1}`,
      actor: index % 2 === 0 ? 'مدیر فروشگاه' : 'کارمند فروش',
      action: index === 0 || index === 6 ? 'created' : index === 1 ? 'deleted' : 'updated',
      created_at: `2026-12-18T10:0${6 - index}:00+00:00`,
    }))
    serve({
      'GET /auth/me': { status: 200, data: admin },
      'GET /dashboard': {
        status: 200,
        data: {
          total_products: 42,
          incomplete_products: 3,
          changes_today: 12,
          bale_outbox: { pending: 2, failed: 1 },
          recent_changes: changes,
        },
      },
    })
    renderRoute('/', { strict: true })
    const section = await screen.findByRole('region', { name: 'آخرین تغییرات' })
    const items = within(section).getAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(Array.from(section.querySelectorAll('bdi')).map((el) => el.textContent)).toEqual([
      'مدیر فروشگاه',
      'کارمند فروش',
      'مدیر فروشگاه',
      'کارمند فروش',
      'مدیر فروشگاه',
    ])
    for (const actor of section.querySelectorAll('bdi'))
      expect(actor).toHaveAttribute('dir', 'auto')
    expect(within(items[0]!).getByText('ثبت:')).toBeInTheDocument()
    expect(items.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'محصول 1',
      'محصول 2',
      'محصول 3',
      'محصول 4',
      'محصول 5',
    ])
    expect(screen.queryByText('محصول 6')).not.toBeInTheDocument()
    const summary = within(screen.getByRole('region', { name: 'خلاصه موجودی' }))
    expect(summary.getAllByRole('definition').map((value) => value.textContent)).toEqual([
      '۴۲',
      '۳',
      '۱۲',
    ])
  })

  it('وقتی کمتر از ۵ تغییر وجود دارد همه موارد موجود را نمایش می‌دهد', async () => {
    serve({
      'GET /auth/me': { status: 200, data: admin },
      'GET /dashboard': {
        status: 200,
        data: {
          total_products: 10,
          incomplete_products: 1,
          changes_today: 2,
          recent_changes: [
            {
              id: 2,
              product_name: 'شیر',
              actor: 'امیر',
              action: 'updated',
              created_at: '2026-12-18T10:05:00+00:00',
            },
            {
              id: 1,
              product_name: 'عسل',
              actor: 'امیر',
              action: 'created',
              created_at: '2026-12-18T10:00:00+00:00',
            },
          ],
        },
      },
    })
    renderRoute('/', { strict: true })
    const section = await screen.findByRole('region', { name: 'آخرین تغییرات' })
    expect(within(section).getAllByRole('listitem')).toHaveLength(2)
  })
})
