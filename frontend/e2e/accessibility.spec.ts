import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { login, noOverflow, theme } from './helpers'

const routes = [
  '/products',
  '/products/1',
  '/products/new',
  '/products/1/edit',
  '/',
  '/profile',
  '/change-password',
  '/incomplete-products',
  '/settings',
  '/bale-outbox',
  '/catalog',
]

for (const width of [320, 1280]) {
  for (const dark of [false, true]) {
    test(`login ${width}px ${dark ? 'dark' : 'light'} accessibility`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/login')
      await expect(page.getByRole('heading', { name: 'ورود', exact: true })).toBeVisible()
      await theme(page, dark)
      await noOverflow(page)
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(scan.violations).toEqual([])
    })
  }
}

for (const width of [320, 390, 768, 1023, 1024, 1280]) {
  for (const dark of [false, true]) {
    test(`${width}px ${dark ? 'dark' : 'light'}: responsive and WCAG 2.1 AA`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(180000)
      await page.setViewportSize({ width, height: 900 })
      await login(page)
      await theme(page, dark)
      for (const route of routes) {
        await page.goto(route)
        await expect(page.locator('h1')).toBeVisible()
        await page.waitForLoadState('networkidle')
        await noOverflow(page)
        if (
          (width === 320 && !dark && ['/products/new', '/settings'].includes(route)) ||
          (width === 1280 && dark && ['/products', '/settings'].includes(route))
        ) {
          await page.screenshot({
            path: testInfo.outputPath(`${route.replaceAll('/', '-')}.png`),
            fullPage: true,
          })
        }
        if (width >= 1024 && route !== '/catalog') {
          await expect(page.getByTestId('desktop-sidebar')).toBeVisible()
        }
        if (route === '/products') {
          await expect(
            page.getByRole('navigation', { name: 'ناوبری اصلی', exact: true }),
          ).toBeVisible({ visible: width >= 1024 })
          await expect(
            page.getByRole('navigation', { name: 'ناوبری پایین', exact: true }),
          ).toBeVisible({ visible: width < 1024 })
        }
        const scan = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
        expect(scan.violations, `${route} at ${width}px ${dark ? 'dark' : 'light'}`).toEqual([])
      }
    })
  }
}
