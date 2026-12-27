import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { noOverflow } from './helpers'
for (const width of [320, 390])
  for (const dark of [false, true]) {
    test(`compact Users header and exclusive roles ${width} ${dark ? 'dark' : 'light'}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 844 })
      await page.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname
        if (path === '/api/auth/me')
          await route.fulfill({
            json: {
              username: 'layout',
              display_name: 'آزمون',
              role: 'super_admin',
              must_change_password: false,
              hidden_fields: [],
              permissions: [
                'account:manage',
                'product:read',
                'product:write',
                'settings:manage',
                'product:incomplete',
              ],
            },
          })
        else if (path === '/api/users') await route.fulfill({ json: [] })
        else await route.fulfill({ status: 404, json: { detail: { code: 'not_found' } } })
      })
      await page.goto('/users')
      const header = page.getByRole('banner')
      const theme = header.getByRole('button', { name: 'حالت تاریک' })
      if ((await theme.getAttribute('aria-pressed')) !== String(dark)) await theme.click()
      expect((await header.boundingBox())!.height).toBe(55)
      const title = (await header.getByText('مدیریت کاربران', { exact: true }).boundingBox())!
      expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThanOrEqual(1)
      for (const face of await header.locator('.appbar-face').all())
        expect((await face.boundingBox())!.width).toBe(34)
      const admin = page.getByRole('button', { name: 'ایجاد ادمین', exact: true })
      const staff = page.getByRole('button', { name: 'ایجاد کاربر معمولی', exact: true })
      for (const [selected, other, label] of [
        [admin, staff, 'ایجاد ادمین'],
        [staff, admin, 'ایجاد کاربر معمولی'],
        [admin, staff, 'ایجاد ادمین'],
      ] as const) {
        await selected.click()
        await expect(selected).toHaveAttribute('aria-pressed', 'true')
        await expect(other).toHaveAttribute('aria-pressed', 'false')
        await page.mouse.move(0, 0) // Inspect the selected state independently of hover styling.
        expect(await selected.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
          'rgb(245, 158, 11)',
        )
        expect(await other.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
          'rgb(245, 158, 11)',
        )
        await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
        await expect(page.getByLabel('رمز عبور موقت', { exact: true })).toHaveValue('')
      }
      await noOverflow(page)
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
        ).violations,
      ).toEqual([])
      await page.screenshot({ path: testInfo.outputPath('users-refined.png') })
    })
  }
