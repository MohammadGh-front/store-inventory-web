import { expect, test } from '@playwright/test'
import { headers, login, noOverflow } from './helpers'

test('one partial word and several words both find products (D208)', async ({ page }) => {
  await login(page)
  const search = page.getByLabel('جستجوی محصول', { exact: true })
  const seed = page.getByRole('link', { name: /^جزئیات شیر کم چرب/ })
  await search.fill('شی')
  await expect(seed).toBeVisible()
  await search.fill('شیر کم')
  await expect(seed).toBeVisible()
  await search.fill('شیر ناموجودxyz')
  await expect(page.getByText('محصولی با این جستجو پیدا نشد.')).toBeVisible()
  await page.goto('/catalog')
  const catalogSearch = page.getByLabel('جستجوی محصول', { exact: true })
  await catalogSearch.fill('شی')
  await expect(page.getByText(/شیر کم چرب/).first()).toBeVisible()
  await catalogSearch.fill('شیر کم')
  await expect(page.getByText(/شیر کم چرب/).first()).toBeVisible()
})

test('long supplier and price text wrap; compact numeric prices retain their labels', async ({
  page,
}) => {
  await login(page)
  const textPrice = 'Price'.repeat(80)
  const result = await page.request.post('/api/products', {
    headers: { ...headers, Origin: new URL(page.url()).origin },
    data: {
      name: `محصول بررسی m${Date.now().toString(36)}`,
      supplier: 'ت'.repeat(200),
      purchase_price: textPrice,
      dollar_price: textPrice,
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
  await expect(page.getByText(textPrice, { exact: true })).toHaveCount(2)
  await expect(page.getByText('قیمت تک', { exact: true })).toBeVisible()
  await expect(page.getByText('قیمت عمده', { exact: true })).toBeVisible()
  await expect(page.getByText('قیمت‌ها به تومان', { exact: true })).toHaveCount(1)
  await page.goto('/products')
  await expect(page.getByText(textPrice, { exact: true })).toHaveCount(1)
  await noOverflow(page)
  await page.goto(`/products/${product.id}`)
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
    .getByRole('list', { name: 'محصولات کاتالوگ' })
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(1)
  await expect(page.getByText('قیمت محصولات به تومان می‌باشد', { exact: true })).toHaveCount(1)
})
