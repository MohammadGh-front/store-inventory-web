import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { login, noOverflow, speech } from './helpers'

for (const width of [320, 390, 768, 1024, 1280]) {
  for (const dark of [false, true]) {
    test(`catalog text prices and both views: ${width}px ${dark ? 'dark' : 'light'}`, async ({
      browser,
    }, testInfo) => {
      const context = await browser.newContext({
        baseURL: 'https://edge',
        ignoreHTTPSErrors: true,
        viewport: { width, height: 900 },
        locale: 'fa-IR',
      })
      try {
        await context.addInitScript(
          (value) => localStorage.setItem('store-inventory-theme', value ? 'dark' : 'light'),
          dark,
        )
        const page = await context.newPage()
        await page.route('**/api/public/products*', (route) =>
          route.fulfill({
            json: {
              items: [
                {
                  id: 501,
                  name: 'ابزار خیاطی',
                  image: null,
                  retail_price: 'تماس بگیرید — قیمت توافقی',
                  wholesale_price: 'متن'.repeat(50),
                },
                {
                  id: 502,
                  name: 'دکمه',
                  image: null,
                  retail_price: '۹۰۰۷۱۹۹۲۵۴۷۴۰۹۹۳',
                  wholesale_price: null,
                },
              ],
              next_cursor: null,
            },
          }),
        )
        await page.goto('/catalog')
        for (const mode of ['grid', 'list'] as const) {
          await page
            .getByRole('button', { name: mode === 'grid' ? 'نمایش کارت/کاشی' : 'نمایش لیست' })
            .click()
          const products = page.getByRole('list', { name: 'محصولات کاتالوگ' })
          await expect(products).toHaveAttribute('data-view', mode)
          await expect(products.getByRole('listitem')).toHaveCount(2)
          await expect(page.getByText('تماس بگیرید — قیمت توافقی', { exact: true })).toBeVisible()
          await expect(page.getByText('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳', { exact: true })).toBeVisible()
          await noOverflow(page)
          const scan = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
          expect(scan.violations).toEqual([])
          await page.screenshot({
            path: testInfo.outputPath(`catalog-${mode}.png`),
            fullPage: true,
          })
        }
        await page.reload()
        await expect(page.getByRole('button', { name: 'نمایش لیست' })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
      } finally {
        await context.close()
      }
    })
  }
}

test('public voice recognition uses the search gate without exposing account navigation', async ({
  page,
}) => {
  await speech(page)
  await page.goto('/catalog')
  await page.getByRole('button', { name: 'جستجوی صوتی' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('شیر کم چرب')
  await expect(page.getByRole('list', { name: 'محصولات کاتالوگ' })).toBeVisible()
  await expect(page.locator('a[href^="/developer"], a[href="/users"]')).toHaveCount(0)
})

test('Super Admin manages only Admin/Staff and has no Developer access', async ({ page }) => {
  await login(page, 'super_admin')
  await page.goto('/users')
  await page.getByRole('button', { name: 'ایجاد ادمین', exact: true }).click()
  const username = `qa-admin-${Date.now()}`
  await page.getByLabel('نام کاربری', { exact: true }).fill(username)
  await page.getByLabel('نام نمایشی', { exact: true }).fill('حساب آزمایشی مدیریت')
  await page.getByLabel('رمز عبور موقت', { exact: true }).fill('Temporary123!')
  await page.getByLabel('تکرار رمز عبور موقت', { exact: true }).fill('Temporary123!')
  await page.getByRole('button', { name: 'ثبت حساب', exact: true }).click()
  await expect(
    page.getByText('حساب ایجاد شد؛ رمز موقت باید در اولین ورود تغییر کند.'),
  ).toBeVisible()
  await page.getByRole('button', { name: `حذف حساب ${username}`, exact: true }).click()
  await page.getByRole('button', { name: 'تأیید حذف حساب', exact: true }).click()
  await expect(page.getByText('حساب حذف شد.', { exact: true })).toBeVisible()
  expect((await page.request.get('/api/developer/system')).status()).toBe(404)
  expect((await page.request.get('/api/backups/settings')).status()).toBe(404)
  await page.goto('/developer')
  await expect(page.getByRole('heading', { name: 'صفحه پیدا نشد' })).toBeVisible()
})
