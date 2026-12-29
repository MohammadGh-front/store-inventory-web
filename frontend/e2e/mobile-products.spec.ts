import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { noOverflow, speech, theme } from './helpers'

for (const width of [320, 390]) {
  for (const dark of [false, true]) {
    for (const role of ['admin', 'super_admin', 'developer', 'staff']) {
      test(`Products ${role} ${width}px ${dark ? 'dark' : 'light'}`, async ({ page }, testInfo) => {
        const privileged = role !== 'staff'
        const managesAccounts = role === 'super_admin' || role === 'developer'
        const permissions = [
          'product:read',
          'product:write',
          'product:export',
          ...(privileged ? ['product:incomplete', 'settings:manage'] : []),
          ...(managesAccounts ? ['account:manage'] : []),
          ...(role === 'developer' ? ['developer:manage', 'backup:manage'] : []),
        ]
        const products = Array.from({ length: 16 }, (_, index) => ({
          id: index + 1,
          name:
            index === 0
              ? 'سوزن چرخ خانگی ارگان'
              : index === 1
                ? 'مداد'
                : `محصول آزمایشی ${index + 1}`,
          ...(privileged ? { code: index === 0 ? '001-m36/آ' : index === 1 ? 'm4' : null } : {}),
          purchase_price: index === 1 ? 'قیمت خرید پس از استعلام از فروشنده' : '45000',
          retail_price: index === 2 ? '1234567890123456789012345678901234567890' : '65000',
          wholesale_price: null,
          purchase_price_date: null,
          image: null,
          version: 1,
        }))
        await page.setViewportSize({ width, height: 760 })
        await speech(page)
        await page.route('**/api/**', async (route) => {
          const path = new URL(route.request().url()).pathname
          if (path === '/api/auth/me') {
            await route.fulfill({
              json: {
                username: 'layout-test',
                display_name: 'آزمون چیدمان',
                role,
                must_change_password: false,
                permissions,
                hidden_fields: privileged ? [] : ['code', 'supplier', 'dollar_price'],
              },
            })
          } else if (path === '/api/products/access') {
            await route.fulfill({
              json: {
                locked: false,
                limit: 30,
                used: 0,
                remaining: 30,
                hidden_fields: privileged ? [] : ['code', 'supplier', 'dollar_price'],
              },
            })
          } else if (path === '/api/products') {
            await route.fulfill({ json: { items: products, next_cursor: null } })
          } else {
            await route.fulfill({ status: 404, json: { detail: { code: 'not_found' } } })
          }
        })
        await page.goto('/products')
        await expect(page.getByText(products[0]!.name, { exact: true })).toBeVisible()
        await theme(page, dark)
        await page.evaluate(() => document.fonts.ready)
        const search = page.getByRole('searchbox')
        await expect(search).toHaveAttribute('placeholder', 'جستجو')
        const searchBox = (await search.boundingBox())!
        for (const name of ['خروجی اکسل', 'تازه‌سازی فهرست', 'جستجوی صوتی']) {
          const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
          expect(Math.abs(box.y - searchBox.y)).toBeLessThanOrEqual(1)
          expect(box.width).toBeGreaterThanOrEqual(44)
          expect(box.height).toBeGreaterThanOrEqual(44)
        }
        expect(searchBox.width).toBeGreaterThanOrEqual(44)
        expect((await page.getByRole('search').boundingBox())!.width).toBeGreaterThanOrEqual(130)
        await expect(page.getByText('001-m36/آ', { exact: true })).toHaveCount(privileged ? 1 : 0)
        const rows = page.getByRole('main').getByRole('listitem')
        expect((await rows.first().boundingBox())!.y - searchBox.y).toBeLessThanOrEqual(88)
        const shortName = rows.nth(1).getByText('مداد', { exact: true })
        expect(await shortName.evaluate((el) => getComputedStyle(el).fontSize)).toBe('13px')
        if (privileged) {
          const nameBox = (await shortName.boundingBox())!
          const codeBox = (await rows
            .nth(1)
            .getByText('m4', { exact: true })
            .locator('..')
            .boundingBox())!
          const inkWidth = await shortName.evaluate((el) => {
            const range = document.createRange()
            range.selectNodeContents(el)
            return range.getBoundingClientRect().width
          })
          expect(nameBox.width - inkWidth).toBeLessThanOrEqual(1)
          expect(nameBox.x - codeBox.x - codeBox.width).toBeGreaterThanOrEqual(4)
          expect(nameBox.x - codeBox.x - codeBox.width).toBeLessThanOrEqual(10)
        }
        await expect(rows.first().getByRole('definition').last()).toHaveText('—')
        const header = page.getByRole('banner')
        const menu = (await header
          .getByRole('button', { name: 'باز کردن منوی کاربری' })
          .boundingBox())!
        await expect(header.getByRole('link', { name: /پروفایل کاربر/ })).toHaveCount(0)
        const toggle = (await header.getByRole('button', { name: 'حالت تاریک' }).boundingBox())!
        const title = (await header.getByText('محصولات', { exact: true }).boundingBox())!
        expect(menu.x).toBeGreaterThan(title.x)
        expect(title.x).toBeGreaterThan(toggle.x)
        expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThanOrEqual(1)
        for (const control of [menu, toggle]) {
          expect(control.width).toBeGreaterThanOrEqual(44)
          expect(control.height).toBeGreaterThanOrEqual(44)
        }
        const bottom = page.getByRole('navigation', { name: 'ناوبری پایین' })
        await expect(bottom.getByRole('link')).toHaveCount(privileged ? 4 : 2)
        await expect(bottom.getByRole('link', { name: 'مدیریت کاربران' })).toHaveCount(0)
        const labels = await bottom.locator('a > span:last-child').evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect()
            return {
              top: box.top,
              height: box.height,
              overflow: element.scrollWidth - element.clientWidth,
            }
          }),
        )
        expect(new Set(labels.map((label) => label.top)).size).toBe(1)
        for (const label of labels) {
          expect(label.height).toBeLessThanOrEqual(16)
          expect(label.overflow).toBeLessThanOrEqual(1)
        }
        await noOverflow(page)
        const scan = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
        expect(scan.violations).toEqual([])
        await page.screenshot({ path: testInfo.outputPath('products-top.png') })
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const lastRow = (await rows.last().boundingBox())!
        const fab = (await page
          .getByRole('link', { name: 'افزودن محصول', exact: true })
          .last()
          .boundingBox())!
        expect(lastRow.y).toBeGreaterThanOrEqual(0)
        expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(fab.y - 8)
        await noOverflow(page)
        await page.screenshot({ path: testInfo.outputPath('products-bottom.png') })
        await page.getByRole('button', { name: 'باز کردن منوی کاربری' }).click()
        const drawer = page.getByRole('dialog', { name: 'منوی کاربری' })
        await expect(drawer.getByRole('link', { name: 'مدیریت کاربران' })).toHaveCount(
          managesAccounts ? 1 : 0,
        )
        await page.keyboard.press('Escape')
        await expect(page.getByRole('button', { name: 'باز کردن منوی کاربری' })).toBeFocused()
      })
    }
  }
}
