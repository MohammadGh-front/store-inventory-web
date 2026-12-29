import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { noOverflow, theme } from './helpers'

const cases = [
  { path: '/', title: 'داشبورد', role: 'super_admin' },
  { path: '/', title: 'داشبورد', role: 'staff' },
  { path: '/products', title: 'محصولات', role: 'super_admin' },
  { path: '/products', title: 'محصولات', role: 'staff' },
  { path: '/incomplete-products', title: 'محصولات ناقص', role: 'super_admin' },
  { path: '/settings', title: 'تنظیمات', role: 'super_admin' },
]

for (const width of [320, 390]) {
  for (const dark of [false, true]) {
    for (const scenario of cases) {
      test(`${scenario.title} ${scenario.role} ${width}px ${dark ? 'dark' : 'light'}`, async ({
        page,
      }, testInfo) => {
        const privileged = scenario.role !== 'staff'
        await page.setViewportSize({ width, height: width === 320 ? 640 : 844 })
        const products = Array.from({ length: 14 }, (_, index) => ({
          id: index + 1,
          name: index === 0 ? 'سوزن چرخ خانگی ارگان' : `محصول ناقص ${index + 1}`,
          code: null,
          supplier: null,
          purchase_price: 'توافقی پس از تماس',
          retail_price: '12000',
          wholesale_price: null,
          purchase_price_date: '1405/08/01',
          image: null,
          version: 1,
        }))
        await page.route('**/api/**', async (route) => {
          const path = new URL(route.request().url()).pathname
          if (path === '/api/auth/me') {
            await route.fulfill({
              json: {
                username: 'layout-test',
                display_name: 'آزمون چیدمان',
                role: scenario.role,
                must_change_password: false,
                permissions: [
                  'product:read',
                  'product:write',
                  'product:export',
                  ...(privileged
                    ? ['settings:manage', 'product:incomplete', 'account:manage']
                    : []),
                ],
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
          } else if (path === '/api/dashboard') {
            await route.fulfill({
              json: {
                total_products: 315,
                changes_today: 336,
                ...(privileged
                  ? {
                      incomplete_products: 229,
                      bale_outbox: {
                        pending: 23,
                        processing: 5,
                        sent: 1234,
                        failed: 12,
                        ignored: 9876,
                      },
                    }
                  : {}),
                recent_changes: Array.from({ length: 7 }, (_, index) => ({
                  id: index + 1,
                  product_name:
                    index === 0
                      ? 'نام محصول بسیار طولانی برای آزمون چیدمان '.repeat(4)
                      : products[index]!.name,
                  actor: index === 0 ? 'مدیر فروشگاه' : index === 1 ? 'همکار فروش' : 'امیر',
                  action: 'updated',
                  created_at: '2026-12-21T07:00:00Z',
                })),
              },
            })
          } else if (path === '/api/products/incomplete' || path === '/api/products') {
            await route.fulfill({
              json: {
                items: products.map((product) =>
                  Object.fromEntries(
                    Object.entries(product).filter(
                      ([field]) => privileged || !['code', 'supplier'].includes(field),
                    ),
                  ),
                ),
                total: products.length,
                next_cursor: null,
              },
            })
          } else if (path === '/api/settings') {
            await route.fulfill({
              json: {
                catalog_enabled: true,
                catalog_url: 'https://aziin-shop.ir/catalog',
                bale_enabled: true,
                bale_bot_token: '********',
                bale_chat_id: '@test_dehshiri',
              },
            })
          } else {
            await route.fulfill({ status: 404, json: { detail: { code: 'not_found' } } })
          }
        })
        await page.goto(scenario.path)
        await expect(
          page.getByRole('main').getByRole('heading', { name: scenario.title, exact: true }),
        ).toBeAttached()
        if (scenario.path === '/settings')
          await expect(page.getByRole('link', { name: 'دریافت PNG' })).toBeVisible()
        if (scenario.path === '/incomplete-products')
          await expect(page.getByText('۱۴ محصول با قیمت ناقص')).toBeVisible()
        if (scenario.path === '/')
          await expect(page.getByRole('region', { name: 'خلاصه موجودی' })).toBeVisible()
        if (scenario.path === '/products')
          await expect(
            page.getByRole('link', { name: 'جزئیات سوزن چرخ خانگی ارگان' }),
          ).toBeVisible()
        await theme(page, dark)
        // Exercise the same production safe-area formulas with a nonzero bottom inset.
        if (dark)
          await page.evaluate(() => {
            document.documentElement.style.setProperty('--app-safe-bottom', '24px')
            document.documentElement.style.setProperty('--app-safe-right', '12px')
          })
        const header = page.getByRole('banner')
        expect((await header.boundingBox())!.height).toBe(scenario.path === '/products' ? 65 : 51)
        for (const face of await header.locator('.appbar-face:visible').all()) {
          expect((await face.boundingBox())!.width).toBe(scenario.path === '/products' ? 36 : 32)
          expect((await face.boundingBox())!.height).toBe(scenario.path === '/products' ? 36 : 34)
        }
        if (scenario.path === '/products') {
          await expect(page.getByRole('searchbox')).toHaveAttribute('placeholder', 'جستجو')
          expect((await page.getByRole('searchbox').boundingBox())!.height).toBe(44)
        }
        if (scenario.path === '/incomplete-products') {
          expect(
            await page
              .getByRole('main')
              .getByRole('listitem')
              .first()
              .locator('p')
              .evaluate((el) => getComputedStyle(el).fontSize),
          ).toBe('13px')
          await expect(page.getByRole('main').getByRole('listitem').locator('span')).toHaveCount(0)
          expect(
            (await page.getByRole('main').getByRole('listitem').first().boundingBox())!.height,
          ).toBeLessThanOrEqual(54) // 44px action + 8px vertical padding + 2px border.
        }
        const menu = (await header
          .getByRole('button', { name: 'باز کردن منوی کاربری' })
          .boundingBox())!
        const profile =
          scenario.path === '/products'
            ? null
            : (await header.getByRole('link', { name: /پروفایل کاربر/ }).boundingBox())!
        if (profile) {
          const menuFace = (await header
            .getByRole('button', { name: 'باز کردن منوی کاربری' })
            .locator('span')
            .boundingBox())!
          const profileFace = (await header
            .getByRole('link', { name: /پروفایل کاربر/ })
            .locator('.appbar-face')
            .boundingBox())!
          expect(menuFace.x - profileFace.x - profileFace.width).toBe(6)
          expect(profile.x + profile.width).toBeLessThanOrEqual(menu.x)
        } else {
          await expect(header.getByRole('link', { name: /پروفایل کاربر/ })).toHaveCount(0)
        }
        const toggle = (await header.getByRole('button', { name: 'حالت تاریک' }).boundingBox())!
        const title = (await header.getByText(scenario.title, { exact: true }).boundingBox())!
        expect(menu.x).toBeGreaterThan(profile?.x ?? title.x)
        if (profile) expect(profile.x).toBeGreaterThan(title.x)
        expect(title.x).toBeGreaterThan(toggle.x)
        expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThanOrEqual(1)
        const heading = (await page
          .getByRole('main')
          .getByRole('heading', { name: scenario.title, exact: true })
          .boundingBox())!
        expect(heading.width).toBeLessThanOrEqual(1)
        expect(heading.height).toBeLessThanOrEqual(1)
        const bottom = page.getByRole('navigation', { name: 'ناوبری پایین' })
        await expect(bottom.getByRole('link')).toHaveCount(privileged ? 4 : 2)
        await expect(bottom.getByRole('link', { name: 'مدیریت کاربران' })).toHaveCount(0)
        const active = bottom.locator('a[aria-current="page"]')
        await expect(active).toHaveCount(1)
        const indicator = (await active.locator('span').first().boundingBox())!
        const activeIcon = (await active.locator('svg').boundingBox())!
        expect(indicator.width).toBe(24)
        expect(indicator.height).toBe(4)
        expect(
          Math.abs(indicator.x + indicator.width / 2 - activeIcon.x - activeIcon.width / 2),
        ).toBeLessThanOrEqual(1)
        const labels = await bottom.locator('a > span:last-child').evaluateAll((nodes) =>
          nodes.map((node) => ({
            top: node.getBoundingClientRect().top,
            height: node.getBoundingClientRect().height,
            overflow: node.scrollWidth - node.clientWidth,
          })),
        )
        expect(new Set(labels.map((label) => label.top)).size).toBe(1)
        for (const label of labels) {
          expect(label.height).toBeLessThanOrEqual(16)
          expect(label.overflow).toBeLessThanOrEqual(1)
        }
        for (const box of profile ? [menu, profile, toggle] : [menu, toggle]) {
          expect(box.width).toBeGreaterThanOrEqual(44)
          expect(box.height).toBeGreaterThanOrEqual(44)
        }
        for (const control of await page.getByRole('main').locator('a,button,input,select').all()) {
          const box = await control.boundingBox()
          if (box) {
            expect(box.width).toBeGreaterThanOrEqual(44)
            expect(box.height).toBeGreaterThanOrEqual(44)
          }
        }
        if (scenario.path === '/') {
          await expect(
            page.getByRole('region', { name: 'خلاصه موجودی' }).getByRole('definition'),
          ).toHaveCount(privileged ? 3 : 2)
          await expect(
            page.getByRole('region', { name: 'آخرین تغییرات' }).getByRole('listitem'),
          ).toHaveCount(5)
          const cards = await page
            .getByRole('region', { name: 'خلاصه موجودی' })
            .locator('dl > div')
            .all()
          for (const card of cards)
            expect((await card.boundingBox())!.height).toBeLessThanOrEqual(88)
          for (const card of cards) {
            expect(await card.locator('dd').evaluate((el) => getComputedStyle(el).fontWeight)).toBe(
              '800',
            )
            expect(await card.locator('dd').evaluate((el) => getComputedStyle(el).fontSize)).toBe(
              '24px',
            )
            expect(await card.locator('dd').evaluate((el) => getComputedStyle(el).flexShrink)).toBe(
              '0',
            )
            expect(
              await card
                .locator('dt > span')
                .first()
                .evaluate((el) => getComputedStyle(el).flexShrink),
            ).toBe('0')
          }
          const actors = page.getByRole('region', { name: 'آخرین تغییرات' }).locator('bdi')
          await expect(actors.nth(0)).toHaveText('مدیر فروشگاه')
          await expect(actors.nth(1)).toHaveText('همکار فروش')
          await expect(actors.nth(0)).toHaveAttribute('dir', 'auto')
          const productName = page
            .getByRole('region', { name: 'آخرین تغییرات' })
            .locator('li > div > p')
            .first()
          expect(await productName.evaluate((el) => getComputedStyle(el).fontSize)).toBe('13px')
          if (privileged) {
            const queue = page.getByRole('region', { name: 'وضعیت سیستم' })
            const ignored = queue.getByRole('term').filter({ hasText: 'نادیده‌گرفته‌شده' })
            const pending = queue.getByRole('term').filter({ hasText: 'در انتظار ارسال' })
            expect(
              await ignored
                .locator('span')
                .first()
                .evaluate((el) => getComputedStyle(el).backgroundColor),
            ).not.toBe(
              await pending
                .locator('span')
                .first()
                .evaluate((el) => getComputedStyle(el).backgroundColor),
            )
            const queueItems = queue.locator('dl > div')
            expect((await queueItems.nth(0).boundingBox())!.y).toBe(
              (await queueItems.nth(1).boundingBox())!.y,
            )
            for (const item of await queueItems.all()) {
              const label = item.locator('dt > span').last()
              const labelBox = (await label.boundingBox())!
              const valueBox = (await item.locator('dd').boundingBox())!
              expect(labelBox.x).toBeGreaterThanOrEqual(valueBox.x + valueBox.width + 3)
              expect(
                await label.evaluate((el) => el.scrollWidth - el.clientWidth),
              ).toBeLessThanOrEqual(1)
            }
          }
          if (privileged) {
            const label = page
              .getByRole('region', { name: 'خلاصه موجودی' })
              .getByText('محصولات ناقص', { exact: true })
            expect(
              await label.evaluate((el) => ({
                overflow: getComputedStyle(el).textOverflow,
                full: el.scrollWidth <= el.clientWidth + 1,
              })),
            ).toEqual({ overflow: 'clip', full: true })
          }
        }
        if (scenario.path === '/settings') {
          const qr = (await page.getByRole('img', { name: 'کد QR کاتالوگ' }).boundingBox())!
          const link = (await page
            .getByRole('link', { name: 'https://aziin-shop.ir/catalog' })
            .boundingBox())!
          expect(qr.x).toBeGreaterThan(link.x)
          const token = (await page.getByLabel('توکن ربات').boundingBox())!
          const chat = (await page.getByLabel('شناسه چت').boundingBox())!
          expect(token.y).toBe(chat.y)
          await expect(page.getByLabel('توکن ربات')).toHaveAttribute('type', 'password')
        }
        await noOverflow(page)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
              .analyze()
          ).violations,
        ).toEqual([])
        await page.screenshot({ path: testInfo.outputPath('mobile-top.png') })
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const last =
          scenario.path === '/incomplete-products' || scenario.path === '/products'
            ? page.getByRole('main').getByRole('listitem').last()
            : page.getByRole('main').locator('a,button,input,select').last()
        const lastBox = (await last.boundingBox())!
        const fabLink = page.getByRole('link', { name: 'افزودن محصول', exact: true }).last()
        const fab = (await fabLink.boundingBox())!
        expect(width - fab.x - fab.width).toBe(16 + (dark ? 12 : 0))
        expect((width === 320 ? 640 : 844) - fab.y - fab.height).toBe(88 + (dark ? 24 : 0))
        expect(fab.height).toBe(44)
        expect(await fabLink.evaluate((el) => getComputedStyle(el).fontSize)).toBe('12px')
        const plus = (await fabLink.locator('svg').boundingBox())!
        expect(plus.width).toBe(20)
        expect(plus.height).toBe(20)
        expect(Math.abs(plus.y + plus.height / 2 - fab.y - fab.height / 2)).toBeLessThanOrEqual(1)
        const nav = (await bottom.boundingBox())!
        expect(lastBox.y).toBeGreaterThanOrEqual(0)
        expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(fab.y - 8)
        expect(fab.y + fab.height).toBeLessThanOrEqual(nav.y - 8)
        await page.screenshot({ path: testInfo.outputPath('mobile-bottom.png') })
      })
    }
  }
}
