import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { headers, login, noOverflow } from './helpers'

test('real HTTPS nginx conceals frontend and API for Guest, Admin, Staff', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'https://edge', ignoreHTTPSErrors: true })
  const page = await context.newPage()
  for (const role of [null, 'admin', 'staff']) {
    await context.clearCookies()
    if (role) {
      const signedIn = await page.request.post('/api/auth/login', {
        headers: { ...headers, Origin: 'https://edge' },
        data: { username: `e2e-${role}`, password: 'E2ePassw0rd!' },
      })
      expect(signedIn.status()).toBe(200)
    }
    for (const path of [
      '/developer',
      '/developer/maintenance',
      '/developer/unknown',
      '/api/developer/users',
      '/api/backups/settings',
    ]) {
      const response = await page.request.get(path)
      expect(response.status(), `${role ?? 'Guest'} ${path}`).toBe(404)
      expect(response.headers()['cache-control']).toContain('no-store')
    }
  }
  await context.clearCookies()
  const signedIn = await page.request.post('/api/auth/login', {
    headers: { ...headers, Origin: 'https://edge' },
    data: { username: 'e2e-developer', password: 'E2ePassw0rd!' },
  })
  expect(signedIn.status()).toBe(200)
  // A hard navigation sends the narrowly scoped Developer session cookie, but
  // does not send normal /api cookies. Remove access to test refresh as well.
  await context.clearCookies({ name: 'access_token' })
  const response = await page.goto('/developer/accounts')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'حساب‌ها و نقش‌ها' })).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
  const robots = await page.request.get('/robots.txt')
  expect(await robots.text()).toContain('Disallow: /developer')
  expect(await robots.text()).toContain('Disallow: /api')
  await context.close()
})

test('Desktop sidebar stays on the right on authenticated pages and forms', async ({ page }) => {
  await login(page, 'staff')
  for (const width of [1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/products', '/products/new', '/products/1/edit', '/profile']) {
      await page.goto(path)
      const sidebar = page.getByTestId('desktop-sidebar')
      await expect(sidebar).toBeVisible()
      const bounds = await sidebar.boundingBox()
      expect(Math.round((bounds?.x ?? 0) + (bounds?.width ?? 0))).toBe(width)
      await noOverflow(page)
    }
  }
  await page.goto('/products')
  await expect(page).toHaveTitle('محصولات | آذین شاپ')
  await expect(page.getByTestId('desktop-sidebar')).toContainText('آذین شاپ')
  await expect(page.getByLabel('جستجوی محصول', { exact: true })).toHaveAttribute(
    'placeholder',
    'نام یا قیمت محصول',
  )
  await expect(page.getByRole('link', { name: 'پنل توسعه‌دهنده' })).toHaveCount(0)
})

test('Developer recovers a soft-deleted product with explicit reauthentication', async ({
  page,
}) => {
  await login(page, 'developer')
  const created = await page.request.post('/api/products', {
    headers: { ...headers, Origin: new URL(page.url()).origin },
    data: { name: `بازیابی آزمون ${Date.now()}`, retail_price: 1500 },
  })
  expect(created.status()).toBe(201)
  const product = (await created.json()) as { id: number; name: string; version: number }
  const deleted = await page.request.delete(`/api/products/${product.id}`, {
    headers: { ...headers, Origin: new URL(page.url()).origin },
    data: { version: product.version },
  })
  expect(deleted.status()).toBe(204)
  await page.goto('/developer/recovery')
  await expect(page.getByText(product.name, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'بازیابی محصول', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'تأیید و اجرا' })).toBeDisabled()
  await dialog.getByLabel('رمز عبور فعلی').fill('E2ePassw0rd!')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'تأیید و اجرا' }).click()
  await expect(dialog).toHaveCount(0)
  expect((await page.request.get(`/api/products/${product.id}`)).status()).toBe(200)
})

for (const width of [320, 1280]) {
  test(`Developer panel ${width}px accessibility and unavailable-host state`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await login(page, 'developer')
    for (const path of [
      '/developer',
      '/developer/maintenance',
      '/developer/backups',
      '/developer/settings',
      '/developer/security',
      '/developer/accounts',
      '/developer/alerts',
    ]) {
      await page.goto(path)
      await expect(
        page.getByRole('heading', { name: 'پنل توسعه‌دهنده', exact: true }),
      ).toBeVisible()
      await page.waitForLoadState('networkidle')
      await noOverflow(page)
      if (path === '/developer/accounts') {
        await page.screenshot({
          path: testInfo.outputPath(`developer-${width}.png`),
          fullPage: true,
        })
      }
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(scan.violations, path).toEqual([])
    }
  })
}
