import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { noOverflow, theme } from './helpers'

for (const width of [320, 390]) {
  for (const dark of [false, true]) {
    test(`incomplete reference ${width}px ${dark ? 'dark' : 'light'}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 })
      await page.route('**/api/**', async (route) => {
        const url = new URL(route.request().url())
        if (url.pathname === '/api/auth/me') {
          await route.fulfill({
            json: {
              username: 'design-test',
              display_name: 'آزمون',
              role: 'admin',
              must_change_password: false,
              hidden_fields: [],
              permissions: [
                'product:read',
                'product:write',
                'product:export',
                'product:incomplete',
                'settings:manage',
              ],
            },
          })
        } else if (url.pathname === '/api/products/incomplete') {
          await route.fulfill({ json: { items: [], total: 0, next_cursor: null } })
        } else if (url.pathname === '/api/products/incomplete/export') {
          await route.fulfill({
            body: 'test workbook',
            contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          })
        } else await route.fulfill({ status: 404, json: { detail: { code: 'not_found' } } })
      })
      await page.goto('/incomplete-products')
      await theme(page, dark)
      const bar = page.getByRole('group', { name: 'نمایش محصولات ناقص' })
      await expect(page.getByRole('combobox', { name: 'نمایش', exact: true })).toBeHidden()
      for (const [label, reason, message] of [
        ['قیمت', 'price', 'همه قیمت‌ها کامل هستند'],
        ['کد', 'code', 'همه محصولات کد دارند'],
        ['تأمین‌کننده', 'supplier', 'همه محصولات تأمین‌کننده دارند'],
      ] as const) {
        const pill = bar.getByRole('button', { name: label, exact: true })
        if (reason !== 'price') {
          await pill.focus()
          await page.keyboard.press('Space')
        }
        await expect(pill).toHaveAttribute('aria-pressed', 'true')
        await expect(bar.locator('[aria-pressed="true"]')).toHaveCount(1)
        await expect(page.getByText(message, { exact: true })).toBeVisible()
        if (reason !== 'price') await expect(page).toHaveURL(new RegExp(`reason=${reason}`))
        const buttons = await bar.getByRole('button').all()
        const boxes = await Promise.all(
          buttons.map(async (button) => (await button.boundingBox())!),
        )
        expect(boxes[0]!.x).toBeGreaterThan(boxes[1]!.x)
        expect(boxes[1]!.x).toBeGreaterThan(boxes[2]!.x)
        for (const box of boxes) {
          expect(box.width).toBeGreaterThanOrEqual(44)
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.y).toBe(boxes[0]!.y)
        }
        await noOverflow(page)
        await page.screenshot({ path: testInfo.outputPath(`${reason}-empty.png`) })
      }
      const request = page.waitForRequest((req) =>
        req.url().includes('/api/products/incomplete/export'),
      )
      await page.getByRole('button', { name: 'خروجی اکسل' }).click()
      expect(new URL((await request).url()).searchParams.get('reason')).toBe('supplier')
      const toggle = page.getByRole('banner').getByRole('button', { name: 'حالت تاریک' })
      expect(await toggle.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px')
      const nav = page.getByRole('navigation', { name: 'ناوبری پایین' })
      await expect(nav.getByRole('link')).toHaveCount(4)
      await expect(nav.getByRole('link', { name: 'محصولات ناقص' })).toHaveAttribute(
        'aria-current',
        'page',
      )
      expect(
        (await nav.locator('a[aria-current="page"] > span').first().boundingBox())!.width,
      ).toBe(64)
      const fab = (await page
        .getByRole('link', { name: 'افزودن محصول', exact: true })
        .last()
        .boundingBox())!
      expect(fab.x + fab.width).toBe(width - 16)
      expect(fab.y + fab.height).toBeLessThan((await nav.boundingBox())!.y)
      const exportBox = (await page.getByRole('button', { name: 'خروجی اکسل' }).boundingBox())!
      expect(exportBox.y + exportBox.height).toBeLessThanOrEqual(fab.y - 8)
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
        ).violations,
      ).toEqual([])
      await page.setViewportSize({ width: 1280, height: 900 })
      await expect(bar).toBeHidden()
      await expect(page.getByRole('combobox', { name: 'نمایش', exact: true })).toHaveValue(
        'supplier',
      )
      await page.getByRole('combobox', { name: 'نمایش', exact: true }).selectOption('code')
      await expect(page.getByText('همه محصولات کد دارند.', { exact: true })).toBeVisible()
    })
  }
}
