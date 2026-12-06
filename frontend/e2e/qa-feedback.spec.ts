import { expect, test } from '@playwright/test'
import { headers, login, noOverflow } from './helpers'

test('single words never expose stale results, including the public API', async ({ page }) => {
  await login(page)
  const calls: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/products?')) calls.push(request.url())
  })
  await page.getByLabel('جستجوی محصول', { exact: true }).fill('شیر')
  await expect(page.getByText('برای جستجو، حداقل دو کلمه وارد کنید.')).toBeVisible()
  await expect(page.getByRole('link', { name: /^جزئیات / })).toHaveCount(0)
  const body = (await (await page.request.get('/api/products?q=شیر')).json()) as {
    items: unknown[]
  }
  expect(body.items).toEqual([])
  expect(calls.filter((url) => new URL(url).searchParams.get('q') === 'شیر')).toEqual([])
  await page.getByLabel('جستجوی محصول', { exact: true }).fill('شیر کم')
  await expect(page.getByRole('link', { name: /^جزئیات شیر/ })).toBeVisible()
  await page.goto('/catalog')
  await page.getByLabel('جستجوی محصول', { exact: true }).fill('شیر')
  await expect(page.getByText('برای جستجو، حداقل دو کلمه وارد کنید.')).toBeVisible()
  expect(
    ((await (await page.request.get('/api/public/products?q=شیر')).json()) as { items: unknown[] })
      .items,
  ).toEqual([])
})

test('long supplier text wraps and compact prices use the new labels', async ({ page }) => {
  await login(page)
  const result = await page.request.post('/api/products', {
    headers: { ...headers, Origin: new URL(page.url()).origin },
    data: {
      name: `محصول بررسی m${Date.now().toString(36)}`,
      supplier: 'ت'.repeat(200),
      retail_price: 123456789012345,
      wholesale_price: 120000000000000,
    },
  })
  expect(result.status()).toBe(201)
  const product = (await result.json()) as { id: number }
  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto(`/products/${product.id}`)
  const supplier = page.getByText('ت'.repeat(200), { exact: true })
  await expect(supplier).toBeVisible()
  expect(await supplier.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  )
  await noOverflow(page)
  await expect(page.getByText('قیمت تک', { exact: true })).toBeVisible()
  await expect(page.getByText('قیمت عمده', { exact: true })).toBeVisible()
  await expect(page.getByText('قیمت‌ها به تومان', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'حذف', exact: true }).click()
  await page.getByRole('button', { name: 'بله، حذف شود', exact: true }).click()
})

test('catalog reflows to one column at narrow zoom widths without horizontal scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 180, height: 900 })
  await page.goto('/catalog')
  await expect(page.locator('main li').first()).toBeVisible()
  await noOverflow(page)
  const columns = await page
    .locator('main ul')
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(1)
  await expect(page.getByText('قیمت‌ها به تومان', { exact: true })).toHaveCount(1)
})
