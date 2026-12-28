import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { noOverflow } from './helpers'

for (const width of [320, 390, 768, 1024, 1280]) {
  for (const dark of [false, true]) {
    test(`designer catalog assets: ${width}px ${dark ? 'dark' : 'light'}`, async ({
      browser,
    }, testInfo) => {
      // Exercise the real production nginx CSP and same-origin static assets.
      const context = await browser.newContext({
        baseURL: 'https://edge',
        ignoreHTTPSErrors: true,
        viewport: { width, height: width === 320 ? 568 : 900 },
        locale: 'fa-IR',
      })
      try {
        await context.addInitScript((dark) => {
          localStorage.setItem('store-inventory-theme', dark ? 'dark' : 'light')
        }, dark)
        const page = await context.newPage()
        const errors: string[] = []
        page.on('pageerror', (error) => errors.push(error.message))
        const response = await page.goto('/catalog')
        expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
        const logo = page.getByRole('img', { name: 'آذین شاپ', exact: true })
        await expect(logo).toHaveAttribute('src', '/images/catalog/catalog-logo.svg')
        // Loading is insufficient: internal SVG styles must actually stay pink,
        // and the transparent corner must not introduce a white box.
        const pixels = await logo.evaluate(async (element) => {
          const image = element as HTMLImageElement
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(image, 0, 0)
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
          let pink = 0
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] === 224 && data[i + 1] === 14 && data[i + 2] === 135) pink++
          }
          return { pink, cornerAlpha: data[3] }
        })
        expect(pixels.pink).toBeGreaterThan(100)
        expect(pixels.cornerAlpha).toBe(0)
        const banner = await page.getByRole('banner').evaluate((element) => {
          const style = getComputedStyle(element)
          return {
            image: style.backgroundImage,
            size: style.backgroundSize,
            position: style.backgroundPosition,
          }
        })
        expect(banner.image).toContain('/images/catalog/catalog-banner-bg.svg')
        expect(banner.size).toBe('cover')
        expect(banner.position).toBe('50% 50%')
        expect((await page.request.get('/images/catalog/catalog-banner-bg.svg')).status()).toBe(200)
        await expect(page.getByRole('link', { name: /اینستاگرام/ })).toHaveAttribute(
          'href',
          'https://www.instagram.com/kharazi.azzin',
        )
        await expect(page.getByRole('link', { name: /صفحه اینستاگرام/ })).toHaveText(
          'صفحه اینستاگرام',
        )
        await expect(page.getByRole('link', { name: /کانال بله/ })).toHaveAttribute(
          'href',
          'https://ble.ir/kharazi_azin',
        )
        const instagram = await page.getByRole('link', { name: /اینستاگرام/ }).boundingBox()
        const bale = await page.getByRole('link', { name: /کانال بله/ }).boundingBox()
        expect(instagram!.x).toBeGreaterThan(bale!.x)
        expect(instagram!.height).toBe(bale!.height)
        await expect(page.locator('details, summary')).toHaveCount(0)
        await expect(page.getByText('درباره و تماس', { exact: true })).toHaveCount(0)
        const heading = page.getByRole('heading', { name: 'فروشگاه آنلاین خرازی آذین', level: 2 })
        await expect(heading).toBeVisible()
        expect(await heading.evaluate((element) => !!element.closest('header'))).toBe(true)
        await expect(page.getByRole('link', { name: /نشانی فروشگاه/ })).toHaveAttribute(
          'href',
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم')}`,
        )
        await expect(
          page.getByText('بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم', { exact: true }),
        ).toHaveCount(1)
        await expect(
          page.getByText(
            'خرازی آذین | فروش انواع دکمه، زیپ، قیچی و سایر ابزارآلات خیاطی — خرید آنلاین و حضوری',
          ),
        ).toBeVisible()
        for (const [display, href] of [
          ['۰۲۱-۵۵۵۹۴۷۲۱', 'tel:+982155594721'],
          ['۰۹۳۵۸۰۹۲۶۰۹', 'tel:+989358092609'],
          ['۰۹۱۲۳۰۴۲۶۱۷', 'tel:+989123042617'],
        ] as const) {
          const phone = page.getByRole('link', { name: `تماس با شماره ${display}` })
          await expect(phone).toBeVisible()
          await expect(phone).toHaveText(display)
          await expect(phone).toHaveAttribute('href', href)
        }
        const search = page.getByRole('searchbox', { name: 'جستجوی محصول' })
        const priceNote = page.getByText('قیمت محصولات به تومان می‌باشد', { exact: true })
        await expect(priceNote).toHaveCount(1)
        await expect(priceNote).toBeInViewport()
        const searchBox = (await search.boundingBox())!
        const noteBox = (await priceNote.boundingBox())!
        expect(noteBox.y).toBeGreaterThanOrEqual(searchBox.y + searchBox.height)
        const grid = page.getByRole('list', { name: 'محصولات کاتالوگ' })
        await expect(grid.getByRole('listitem').first()).toBeVisible()
        expect(
          await grid
            .getByRole('heading')
            .first()
            .evaluate((el) => getComputedStyle(el).fontSize),
        ).toBe(width < 640 ? '13px' : '14px')
        const gridBox = (await grid.boundingBox())!
        expect(gridBox.y).toBeLessThan(page.viewportSize()!.height)
        const columns = await grid.evaluate(
          (element) => getComputedStyle(element).gridTemplateColumns.split(' ').length,
        )
        expect(columns).toBe(width < 640 ? 2 : width < 1024 ? 3 : 4)
        await noOverflow(page)
        const scan = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
        expect(scan.violations).toEqual([])
        expect(errors).toEqual([])
        await page.screenshot({ path: testInfo.outputPath('catalog.png'), fullPage: true })
        await page.keyboard.press('Tab')
        await expect(page.getByRole('button', { name: 'نمایش کارت/کاشی' })).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(page.getByRole('button', { name: 'نمایش لیست' })).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(page.getByRole('link', { name: /نشانی فروشگاه/ })).toBeFocused()
      } finally {
        await context.close()
      }
    })
  }
}
