import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { noOverflow, speech } from './helpers'

for (const width of [320, 390]) {
  for (const dark of [false, true]) {
    for (const role of ['admin', 'super_admin', 'developer', 'staff']) {
      test(`Products reference ${role} ${width}px ${dark ? 'dark' : 'light'}`, async ({
        page,
      }, testInfo) => {
        const privileged = role !== 'staff'
        const requests: string[] = []
        const height = Math.round((width * 1344) / 756)
        await page.setViewportSize({ width, height })
        await page.addInitScript(
          (dark) => localStorage.setItem('store-inventory-theme', dark ? 'dark' : 'light'),
          dark,
        )
        await speech(page)
        await page.route('**/api/**', async (route) => {
          const url = new URL(route.request().url())
          if (url.pathname === '/api/auth/me') {
            await route.fulfill({
              json: {
                username: 'reference',
                display_name: 'آزمون طرح',
                role,
                must_change_password: false,
                permissions: [
                  'product:read',
                  'product:write',
                  'product:export',
                  ...(privileged ? ['product:incomplete', 'settings:manage'] : []),
                ],
                hidden_fields: privileged ? [] : ['code', 'supplier', 'dollar_price'],
              },
            })
          } else if (url.pathname === '/api/products/access') {
            await route.fulfill({
              json: {
                locked: false,
                limit: 30,
                used: 0,
                remaining: 30,
                hidden_fields: privileged ? [] : ['code', 'supplier', 'dollar_price'],
              },
            })
          } else if (url.pathname === '/api/products') {
            requests.push(url.search)
            await route.fulfill({ json: { items: [], next_cursor: null } })
          } else await route.fulfill({ status: 404, json: { detail: { code: 'not_found' } } })
        })
        await page.goto('/products')
        const card = page.getByRole('region', { name: 'هنوز محصولی ثبت نشده است.' })
        await expect(card).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        const header = page.getByRole('banner')
        await expect(header.getByRole('link', { name: /پروفایل کاربر/ })).toHaveCount(0)
        const menu = header.getByRole('button', { name: 'باز کردن منوی کاربری' })
        const toggle = header.getByRole('button', { name: 'حالت تاریک' })
        await expect(toggle).toHaveAttribute('aria-pressed', String(dark))
        const mb = (await menu.boundingBox())!
        const tb = (await toggle.boundingBox())!
        expect(mb.width).toBeGreaterThanOrEqual(44)
        expect(mb.height).toBeGreaterThanOrEqual(44)
        expect(tb.width).toBe(mb.width)
        expect(tb.height).toBe(mb.height)
        const faces = await Promise.all(
          [menu, toggle].map((locator) =>
            locator.locator('span').evaluate((el) => {
              const r = el.getBoundingClientRect()
              const css = getComputedStyle(el)
              return {
                width: r.width,
                height: r.height,
                radius: css.borderRadius,
                border: css.borderColor,
              }
            }),
          ),
        )
        expect(faces[0]).toEqual(faces[1])
        expect(faces[0]!.width).toBe(faces[0]!.height)
        const title = (await header.getByText('محصولات', { exact: true }).boundingBox())!
        expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThanOrEqual(1)
        const search = page.getByRole('searchbox')
        await expect(search).toHaveAttribute('placeholder', 'جستجو')
        const searchControl = page.getByRole('search')
        const microphone = searchControl.getByRole('button', { name: 'جستجوی صوتی', exact: true })
        const sb = (await searchControl.boundingBox())!
        const controls = [
          microphone,
          page.getByRole('combobox', { name: 'مرتب‌سازی' }),
          page.getByRole('button', { name: 'خروجی اکسل' }),
          page.getByRole('button', { name: 'تازه‌سازی فهرست' }),
        ]
        for (const control of controls) {
          const box = (await control.boundingBox())!
          expect(Math.abs(box.y - sb.y)).toBeLessThanOrEqual(1)
          expect(box.width).toBeGreaterThanOrEqual(44)
          expect(box.height).toBeGreaterThanOrEqual(44)
        }
        const mic = (await microphone.boundingBox())!
        expect(mic.x).toBeGreaterThanOrEqual(sb.x)
        expect(mic.x + mic.width).toBeLessThanOrEqual(sb.x + sb.width)
        const note = page.getByText('قیمت‌ها به تومان است.', { exact: true })
        expect((await note.boundingBox())!.y).toBeGreaterThanOrEqual(sb.y + sb.height)
        await expect(page.getByText('آخرین تغییرات', { exact: true })).toHaveCount(0)
        await expect(card.locator('a,button')).toHaveCount(0)
        const fab = page.getByRole('link', { name: 'افزودن محصول', exact: true })
        await expect(fab).toHaveCount(1)
        const cb = (await card.boundingBox())!
        const fb = (await fab.boundingBox())!
        const bottom = page.getByRole('navigation', { name: 'ناوبری پایین' })
        const bb = (await bottom.boundingBox())!
        expect(cb.y + cb.height).toBeLessThan(fb.y)
        expect(fb.y + fb.height).toBeLessThan(bb.y)
        expect(Math.abs(cb.x + cb.width / 2 - width / 2)).toBeLessThanOrEqual(1)
        expect(Math.abs(cb.y + cb.height / 2 - height * 0.53)).toBeLessThanOrEqual(30)
        await expect(bottom.getByRole('link')).toHaveCount(privileged ? 4 : 2)
        await noOverflow(page)
        expect(
          await page.evaluate(
            () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
          ),
        ).toBeLessThanOrEqual(1)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
              .analyze()
          ).violations,
        ).toEqual([])
        await page.screenshot({
          path: testInfo.outputPath('products-reference.png'),
          fullPage: true,
        })
        await menu.click()
        const drawer = page.getByRole('dialog', { name: 'منوی کاربری' })
        await expect(drawer.getByRole('link', { name: 'پروفایل' })).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(menu).toBeFocused()
        await page.getByRole('combobox', { name: 'مرتب‌سازی' }).selectOption('name')
        await expect(page).toHaveURL(/sort=name/)
        await expect.poll(() => requests.at(-1)).toContain('sort=name')
        await search.fill('مداد')
        await expect(page).toHaveURL(/q=/)
        await expect.poll(() => requests.at(-1)).toContain('sort=name')
      })
    }
  }
}

test('Products retains the desktop profile and add action when the viewport changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me')
      await route.fulfill({
        json: {
          username: 'desktop',
          display_name: 'آزمون',
          role: 'admin',
          must_change_password: false,
          permissions: [
            'product:read',
            'product:write',
            'product:export',
            'product:incomplete',
            'settings:manage',
          ],
          hidden_fields: [],
        },
      })
    else if (path === '/api/products')
      await route.fulfill({ json: { items: [], next_cursor: null } })
    else await route.fulfill({ status: 404 })
  })
  await page.goto('/products')
  const header = page.getByRole('banner')
  await expect(header.getByRole('link', { name: /پروفایل کاربر/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'افزودن محصول', exact: true })).toHaveCount(1)
  await expect(
    page.getByRole('region', { name: 'هنوز محصولی ثبت نشده است.' }).locator('a,button'),
  ).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 693 })
  await expect(header.getByRole('link', { name: /پروفایل کاربر/ })).toHaveCount(0)
  await expect(header.getByRole('button', { name: 'باز کردن منوی کاربری' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'افزودن محصول', exact: true })).toHaveCount(1)
  await noOverflow(page)
})
