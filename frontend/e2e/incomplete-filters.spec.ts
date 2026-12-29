import { expect, test } from '@playwright/test'
import { PNG } from 'pngjs'
import { headers, login } from './helpers'

for (const scenario of [
  { reason: 'price', field: 'wholesale_price', label: 'قیمت عمده' },
  { reason: 'code', field: 'code', label: 'کد' },
  { reason: 'supplier', field: 'supplier', label: 'تأمین‌کننده' },
  { reason: 'image', field: 'image', label: 'بدون عکس' },
]) {
  test(`real API ${scenario.reason} filter keeps selection and removes completed product`, async ({
    page,
  }) => {
    await login(page, 'super_admin')
    const requestHeaders = { ...headers, Origin: new URL(page.url()).origin }
    const name = `آزمون تکمیل ${scenario.reason} ${Date.now()}`
    const response = await page.request.post('/api/products', {
      headers: requestHeaders,
      data: {
        name,
        code: 'm36',
        supplier: 'فروشنده',
        purchase_price: '1000',
        retail_price: '2000',
        wholesale_price: '1500',
        ...(scenario.reason === 'image' ? {} : { [scenario.field]: null }),
      },
    })
    expect(response.status()).toBe(201)
    const product = (await response.json()) as { id: number }
    try {
      const before = await page.request.get(`/api/products/incomplete?reason=${scenario.reason}`)
      const list = (await before.json()) as { items: { id: number }[]; total: number }
      expect(list.items.some((row) => row.id === product.id)).toBe(true)
      if (scenario.reason === 'price') {
        const dashboard = await page.request.get('/api/dashboard')
        expect((await dashboard.json()).incomplete_products).toBe(list.total)
      }
      await page.goto(
        scenario.reason === 'price'
          ? '/incomplete-products'
          : `/incomplete-products?reason=${scenario.reason}`,
      )
      await expect(page.getByRole('combobox', { name: 'نمایش' })).toHaveValue(scenario.reason)
      await page.getByRole('link', { name: `تکمیل ${name}`, exact: true }).click()
      await page.getByRole('link', { name: 'بستن', exact: true }).click()
      await expect(page.getByRole('combobox', { name: 'نمایش' })).toHaveValue(scenario.reason)
      await page.getByRole('link', { name: `تکمیل ${name}`, exact: true }).click()
      if (scenario.reason === 'image') {
        await page.locator('#image').setInputFiles({
          name: 'image.png',
          mimeType: 'image/png',
          buffer: PNG.sync.write(new PNG({ width: 10, height: 10 })),
        })
      } else await page.getByLabel(scenario.label, { exact: true }).fill('1234')
      await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
      await expect(page.getByRole('combobox', { name: 'نمایش' })).toHaveValue(scenario.reason)
      await expect(page.getByRole('link', { name: `تکمیل ${name}`, exact: true })).toHaveCount(0)
      const after = await page.request.get(`/api/products/incomplete?reason=${scenario.reason}`)
      expect((await after.json()).total).toBe(list.total - 1)
    } finally {
      expect(
        (
          await page.request.delete(`/api/products/${product.id}`, { headers: requestHeaders })
        ).status(),
      ).toBe(204)
    }
  })
}
