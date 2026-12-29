import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test'
import { headers, noOverflow, theme } from './helpers'

type SessionState = Awaited<ReturnType<APIRequestContext['storageState']>>
const test = base.extend<{ storageState: SessionState }, { managerSession: SessionState }>({
  managerSession: [
    async ({ playwright }, use) => {
      const request = await playwright.request.newContext({
        baseURL: 'https://edge',
        ignoreHTTPSErrors: true,
      })
      try {
        expect(
          (
            await request.post('/api/auth/login', {
              headers: { ...headers, Origin: 'https://edge' },
              data: { username: 'e2e-admin', password: 'E2ePassw0rd!' },
            })
          ).status(),
        ).toBe(200)
        await use(await request.storageState())
      } finally {
        await request.dispose()
      }
    },
    { scope: 'worker' },
  ],
  storageState: async ({ managerSession }, use) => {
    await use(managerSession)
  },
})
test.use({ baseURL: 'https://edge', ignoreHTTPSErrors: true })
const secureHeaders = { ...headers, Origin: 'https://edge' }

async function capture(page: Page, path: string) {
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo({ top: 0, behavior: 'instant' })
    await document.fonts.ready
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  })
  await page.screenshot({ path, fullPage: true })
}

declare global {
  interface Window {
    __preparedImages: { name: string; size: number; type: string }[]
  }
}

for (const width of [320, 390])
  for (const dark of [false, true])
    test(`six-change workflow ${width}px ${dark ? 'dark' : 'light'}`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(120000)
      await page.setViewportSize({ width, height: 844 })
      const before = await (await page.request.get('/api/settings')).json()
      let id: number | undefined
      try {
        await page.addInitScript(() => {
          window.__preparedImages = []
          const append = FormData.prototype.append
          FormData.prototype.append = function (
            this: FormData,
            ...args: [string, string | Blob, string?]
          ) {
            const [name, value] = args
            if (name === 'image' && value instanceof File)
              window.__preparedImages.push({ name: value.name, size: value.size, type: value.type })
            return Reflect.apply(append, this, args)
          }
        })
        const sessionCheck = page.waitForResponse((response) =>
          response.url().endsWith('/api/auth/me'),
        )
        await page.goto('/products/new')
        expect((await sessionCheck).status()).toBe(200)
        await theme(page, dark)
        await page.getByLabel('نام محصول', { exact: true }).fill('دکمه تصویردار')
        await expect(page.getByLabel('قیمت تک', { exact: true })).not.toHaveAttribute('required')
        await expect(page.locator('#camera')).toHaveAttribute('capture', 'environment')
        // Generate a genuine large camera-like JPEG, then inspect the actual multipart upload.
        const jpeg = await page.evaluate(() => {
          const canvas = document.createElement('canvas')
          canvas.width = 2400
          canvas.height = 1600
          const context = canvas.getContext('2d')!
          const pixels = context.createImageData(2400, 1600)
          let seed = 123456
          for (let i = 0; i < pixels.data.length; i += 4) {
            seed = (Math.imul(seed, 1664525) + 1013904223) | 0
            pixels.data[i] = seed >>> 24
            pixels.data[i + 1] = (seed >>> 16) & 255
            pixels.data[i + 2] = (seed >>> 8) & 255
            pixels.data[i + 3] = 255
          }
          context.putImageData(pixels, 0, 0)
          return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]!
        })
        const original = Buffer.from(jpeg, 'base64')
        expect(original.length).toBeGreaterThan(1024 * 1024)
        await page
          .locator(width === 320 ? '#camera' : '#image')
          .setInputFiles({ name: 'camera.jpg', mimeType: 'image/jpeg', buffer: original })
        await expect(page.getByRole('button', { name: 'ذخیره', exact: true })).toBeEnabled()
        await expect(page.getByRole('img', { name: 'تصویر محصول', exact: true })).toBeVisible()
        await noOverflow(page)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
              .analyze()
          ).violations,
        ).toEqual([])
        await capture(page, testInfo.outputPath('form.png'))
        const upload = page.waitForRequest(
          (request) => request.url().endsWith('/api/products/save') && request.method() === 'POST',
        )
        const saved = page.waitForResponse(
          (response) =>
            response.url().endsWith('/api/products/save') && response.request().method() === 'POST',
        )
        await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
        await upload
        const response = await saved
        expect(response.status()).toBe(200)
        id = (await response.json()).id
        const prepared = await page.evaluate(() => window.__preparedImages.at(-1)!)
        expect(prepared.type).toBe('image/webp')
        expect(prepared.size).toBeLessThan(original.length / 2)
        expect(prepared.size).toBeLessThan(1024 * 1024)
        await expect(page).toHaveURL(/\/products\/\d+$/)
        const product = await (await page.request.get(`/api/products/${id}`)).json()
        expect(product.retail_price).toBeNull()
        const image = page.getByRole('img', { name: `تصویر ${product.name}`, exact: true })
        await expect(image).toBeVisible()
        expect(
          await image.evaluate((img: HTMLImageElement) =>
            Math.max(img.naturalWidth, img.naturalHeight),
          ),
        ).toBeLessThanOrEqual(1080)
        await page.getByRole('link', { name: 'فهرست محصولات', exact: true }).click()
        await expect(page.getByText(product.name, { exact: true })).toBeVisible()
        const row = page.getByText(product.name, { exact: true }).locator('xpath=ancestor::li')
        await expect(row.locator('img')).toHaveAttribute('width', '36')
        await noOverflow(page)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
              .analyze()
          ).violations,
        ).toEqual([])
        await capture(page, testInfo.outputPath('products.png'))
        await page
          .getByRole('navigation', { name: 'ناوبری پایین' })
          .getByRole('link', { name: 'تنظیمات', exact: true })
          .click()
        await page.getByLabel('نشانی فروشگاه', { exact: true }).fill('نشانی آزمایشی فروشگاه')
        await page.getByRole('button', { name: 'ذخیره اطلاعات تماس', exact: true }).click()
        await expect(page.getByText('اطلاعات تماس ذخیره شد.')).toBeVisible()
        const catalog = await (await page.request.get('/api/public/products')).json()
        expect(catalog.contacts.address).toBe('نشانی آزمایشی فروشگاه')
        await noOverflow(page)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
              .analyze()
          ).violations,
        ).toEqual([])
        await capture(page, testInfo.outputPath('settings.png'))
      } finally {
        await page.request.patch('/api/settings', {
          headers: secureHeaders,
          data: { catalog_contacts: before.catalog_contacts },
        })
        if (id) await page.request.delete(`/api/products/${id}`, { headers: secureHeaders })
      }
    })

test('real Staff session cannot bypass lock/quota/private purchase fields; manual reset restores allowance', async ({
  page,
  browser,
}) => {
  const before = await (await page.request.get('/api/settings')).json()
  const context = await browser.newContext({ baseURL: 'https://edge', ignoreHTTPSErrors: true })
  let createdId: number | undefined
  try {
    expect(
      (
        await context.request.post('/api/auth/login', {
          headers: secureHeaders,
          data: { username: 'e2e-staff', password: 'E2ePassw0rd!' },
        })
      ).status(),
    ).toBe(200)
    expect(
      (
        await page.request.patch('/api/settings', {
          headers: secureHeaders,
          data: {
            staff_editing_locked: true,
            hide_purchase_price_from_staff: true,
            staff_daily_limit: 1,
          },
        })
      ).status(),
    ).toBe(200)
    const counters = await (await page.request.get('/api/settings/staff')).json()
    const staff =
      counters.items.find((row: { display_name: string }) => row.display_name.includes('staff')) ??
      counters.items[0]
    // The isolated seed has one Staff account; never choose a real production user.
    expect(counters.items).toHaveLength(1)
    expect(
      (
        await page.request.post(`/api/settings/staff/${staff.id}/reset`, { headers: secureHeaders })
      ).status(),
    ).toBe(200)
    expect(
      (
        await context.request.post('/api/products', {
          headers: secureHeaders,
          data: { name: 'قفل' },
        })
      ).status(),
    ).toBe(423)
    expect(
      (
        await context.request.post(`/api/settings/staff/${staff.id}/reset`, {
          headers: secureHeaders,
        })
      ).status(),
    ).toBe(403)
    await page.request.patch('/api/settings', {
      headers: secureHeaders,
      data: { staff_editing_locked: false },
    })
    expect(
      (
        await context.request.post('/api/products', {
          headers: secureHeaders,
          data: { name: 'مخفی', purchase_price: 'secret' },
        })
      ).status(),
    ).toBe(403)
    const created = await context.request.post('/api/products', {
      headers: secureHeaders,
      data: { name: 'سهمیه مجاز' },
    })
    expect(created.status()).toBe(201)
    const product = await created.json()
    createdId = product.id
    expect(product).not.toHaveProperty('purchase_price')
    expect(
      (
        await context.request.post('/api/products', {
          headers: secureHeaders,
          data: { name: 'بیشتر' },
        })
      ).status(),
    ).toBe(403)
    const staffPage = await context.newPage()
    await staffPage.goto('/products')
    await expect(
      staffPage.getByRole('link', { name: 'افزودن محصول', exact: true }).last(),
    ).toHaveAttribute('aria-disabled', 'true')
    await expect(staffPage.getByRole('status')).toContainText('تکمیل شده')
    await page.request.post(`/api/settings/staff/${staff.id}/reset`, { headers: secureHeaders })
    expect(
      (
        await context.request.patch(`/api/products/${product.id}`, {
          headers: secureHeaders,
          data: { version: product.version, name: 'پس از ریست' },
        })
      ).status(),
    ).toBe(200)
  } finally {
    if (createdId)
      await page.request.delete(`/api/products/${createdId}`, { headers: secureHeaders })
    await page.request.patch('/api/settings', {
      headers: secureHeaders,
      data: {
        staff_editing_locked: before.staff_editing_locked,
        hide_purchase_price_from_staff: before.hide_purchase_price_from_staff,
        staff_daily_limit: before.staff_daily_limit,
      },
    })
    await context.close()
  }
})
