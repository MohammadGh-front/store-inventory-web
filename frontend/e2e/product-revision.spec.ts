import { expect, test as base, type APIRequestContext } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { headers, noOverflow } from './helpers'

type SessionState = Awaited<ReturnType<APIRequestContext['storageState']>>
const test = base.extend<{ storageState: SessionState }, { edgeSession: SessionState }>({
  // These test downloads/forms, not login throughput. Authenticate once per
  // browser worker so the unchanged production 5/minute auth limit is respected.
  edgeSession: [
    async ({ playwright }, use) => {
      const request = await playwright.request.newContext({
        baseURL: 'https://edge',
        ignoreHTTPSErrors: true,
      })
      try {
        const signedIn = await request.post('/api/auth/login', {
          headers: { ...headers, Origin: 'https://edge' },
          data: { username: 'e2e-admin', password: 'E2ePassw0rd!' },
        })
        expect(signedIn.status()).toBe(200)
        await use(await request.storageState())
      } finally {
        await request.dispose()
      }
    },
    { scope: 'worker' },
  ],
  storageState: async ({ edgeSession }, use) => {
    await use(edgeSession)
  },
})

declare global {
  interface Window {
    __qrBlobTypes: Record<string, string>
  }
}

test.use({ baseURL: 'https://edge', ignoreHTTPSErrors: true })

test('downloaded QR PNG decodes the catalog URL under production CSP; SVG stays downloadable', async ({
  page,
}) => {
  // CSP excludes blob: from connect-src. Observe the actual Blob's MIME, then
  // validate the file saved by the native link without fetching its blob URL.
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL)
    const types: Record<string, string> = {}
    Object.defineProperty(window, '__qrBlobTypes', { value: types })
    URL.createObjectURL = (blob) => {
      const url = create(blob)
      types[url] = blob instanceof Blob ? blob.type : ''
      return url
    }
  })
  const response = await page.goto('/settings')
  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
  const url = ((await (await page.request.get('/api/settings')).json()) as { catalog_url: string })
    .catalog_url
  const pngLink = page.getByRole('link', { name: 'دریافت PNG', exact: true })
  await expect(pngLink).toBeVisible()
  expect(await pngLink.evaluate((a: HTMLAnchorElement) => window.__qrBlobTypes[a.href])).toBe(
    'image/png',
  )
  const pngEvent = page.waitForEvent('download')
  await pngLink.click()
  const download = await pngEvent
  expect(download.suggestedFilename()).toBe('catalog-qr.png')
  expect(await download.failure()).toBeNull()
  const bytes = await readFile((await download.path())!)
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  const png = PNG.sync.read(bytes, { checkCRC: true })
  expect(png.width).toBe(png.height)
  expect(png.width).toBeGreaterThanOrEqual(1024)
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
  expect(decoded?.data).toBe(url)
  const modules = 21 + 4 * (decoded!.version - 1) + 8
  const scale = png.width / modules
  expect(Number.isInteger(scale)).toBe(true)
  // Four complete white modules surround the code, including every opaque pixel.
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const pixel = (y * png.width + x) * 4
      if (
        x < 4 * scale ||
        y < 4 * scale ||
        x >= png.width - 4 * scale ||
        y >= png.height - 4 * scale
      ) {
        if (png.data[pixel] !== 255 || png.data[pixel + 3] !== 255)
          throw new Error('Invalid QR quiet zone')
      }
    }
  }
  const svgEvent = page.waitForEvent('download')
  await page.getByRole('link', { name: 'دریافت SVG', exact: true }).click()
  const svg = await svgEvent
  expect(svg.suggestedFilename()).toBe('catalog-qr.svg')
  const xml = await readFile((await svg.path())!, 'utf8')
  expect(xml).toContain('xmlns="http://www.w3.org/2000/svg"')
  expect(xml).toContain('fill="#fff"')
  expect(await svg.failure()).toBeNull()
})

test('camera capture shares validated preview/upload; free-text Code and purchase-only date survive save', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto('/products/new')
  expect(await page.evaluate(() => window.isSecureContext)).toBe(true)
  const camera = page.getByLabel('گرفتن عکس', { exact: true })
  await expect(camera).toHaveAttribute('accept', 'image/*')
  await expect(camera).toHaveAttribute('capture', 'environment')
  await expect(page.getByLabel('انتخاب تصویر', { exact: true })).not.toHaveAttribute('capture')
  const name = `camera-${testInfo.project.name}-${Date.now()}`
  await page.getByLabel('نام محصول', { exact: true }).fill(name)
  const code = '001-آذین/Ab#%=2+3'
  await page.getByLabel('کد', { exact: true }).fill(code)
  await page.getByLabel('قیمت خرید – اختیاری', { exact: true }).fill('15')
  await page.getByLabel('قیمت تک', { exact: true }).fill('25')
  await page.getByLabel('قیمت عمده – اختیاری', { exact: true }).fill('20')
  await expect(page.getByLabel('تاریخ قیمت خرید', { exact: true })).toBeVisible()
  await expect(page.getByLabel('تاریخ قیمت تک', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('تاریخ قیمت عمده', { exact: true })).toHaveCount(0)
  const image = new PNG({ width: 2160, height: 1080 })
  image.data.fill(255)
  await camera.setInputFiles({
    name: 'camera.png',
    mimeType: 'image/png',
    buffer: PNG.sync.write(image),
  })
  await expect(page.getByRole('img', { name: 'تصویر محصول', exact: true })).toHaveAttribute(
    'src',
    /^blob:/,
  )
  await noOverflow(page)
  await page.screenshot({ path: testInfo.outputPath('camera-form-320.png'), fullPage: true })
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  expect(
    await page
      .getByRole('heading', { name, exact: true })
      .evaluate((el) => getComputedStyle(el).fontSize),
  ).toBe('20px')
  const id = page.url().split('/').pop()!
  const product = (await (await page.request.get(`/api/products/${id}`)).json()) as Record<
    string,
    unknown
  >
  expect(product.code).toBe(code)
  expect(product).not.toHaveProperty('retail_price_date')
  expect(product).not.toHaveProperty('wholesale_price_date')
  const stored = await page.request.get(product.image as string)
  expect(stored.headers()['content-type']).toBe('image/webp')
  const rendered = page.getByRole('img', { name: `تصویر ${name}`, exact: true })
  await expect(rendered).toBeVisible()
  expect(
    await rendered.evaluate(async (el: HTMLImageElement) => {
      await el.decode()
      return [el.naturalWidth, el.naturalHeight]
    }),
  ).toEqual([1080, 540])
  await page.getByRole('link', { name: 'ویرایش', exact: true }).click()
  await expect(page.getByLabel('کد', { exact: true })).toHaveValue(code)
  await expect(camera).toHaveAttribute('capture', 'environment')
  expect(
    (
      await page.request.delete(`/api/products/${id}`, {
        headers: { ...headers, Origin: new URL(page.url()).origin },
      })
    ).status(),
  ).toBe(204)
})
