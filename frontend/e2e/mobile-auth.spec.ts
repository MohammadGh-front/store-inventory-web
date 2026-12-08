import { lookup } from 'node:dns/promises'
import { expect, test } from '@playwright/test'
import { login, seedName, speech } from './helpers'

test.use({ viewport: { width: 390, height: 844 } })

async function localIpOrigin() {
  const upstream = new URL(process.env.E2E_BASE_URL ?? 'http://frontend:5173')
  const { address } = await lookup(upstream.hostname, { family: 4 })
  return `http://${address}:${upstream.port || '80'}`
}

test('HTTP IP phone retains cookies through repeated expiry and hides insecure speech', async ({
  page,
  context,
}) => {
  await speech(page)
  await login(page, 'staff', await localIpOrigin())
  expect(await page.evaluate(() => window.isSecureContext)).toBe(false)
  await expect(page.getByRole('button', { name: 'جستجوی صوتی', exact: true })).toHaveCount(0)
  const initial = (await context.cookies()).find((cookie) => cookie.name === 'refresh_token')!
  expect(initial.secure).toBe(false)
  expect(initial.httpOnly).toBe(true)
  expect(initial.sameSite).toBe('Lax')
  for (let attempt = 0; attempt < 3; attempt++) {
    await context.clearCookies({ name: 'access_token' })
    const refreshed = page.waitForResponse((response) =>
      response.url().endsWith('/api/auth/refresh'),
    )
    await page.getByRole('button', { name: 'تازه‌سازی فهرست', exact: true }).click()
    expect((await refreshed).status()).toBe(200)
    await expect(page.getByRole('link', { name: `جزئیات ${seedName}` })).toBeVisible()
    expect((await context.cookies()).find((cookie) => cookie.name === 'refresh_token')?.value).toBe(
      initial.value,
    )
  }
})

for (const failure of ['network', '503']) {
  test(`HTTP IP phone keeps unsaved form during ${failure} refresh failure and retries`, async ({
    page,
    context,
  }) => {
    await login(page, 'staff', await localIpOrigin())
    await page.getByRole('link', { name: 'افزودن محصول', exact: true }).click()
    const name = `محصول گوشی m${Date.now().toString(36)}`
    await page.getByLabel('نام محصول', { exact: true }).fill(name)
    await page.getByLabel('قیمت تک', { exact: true }).fill('1000')
    await context.clearCookies({ name: 'access_token' })
    await page.route('**/api/auth/refresh', (route) =>
      failure === 'network' ? route.abort('failed') : route.fulfill({ status: 503, body: '{}' }),
    )
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByLabel('نام محصول', { exact: true })).toHaveValue(name)
    await expect(page.getByRole('heading', { name: 'ورود', exact: true })).toHaveCount(0)
    await page.unroute('**/api/auth/refresh')
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'حذف', exact: true }).click()
    await page.getByRole('button', { name: 'بله، حذف شود', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'محصولات', exact: true })).toBeVisible()
  })
}

test('HTTP IP phone can retry a transient session check without logging in again', async ({
  page,
}) => {
  await login(page, 'staff', await localIpOrigin())
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 503, body: '{}' }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'ارتباط با سرور' })).toBeVisible()
  await expect(page.getByLabel('رمز عبور', { exact: true })).toHaveCount(0)
  await page.unroute('**/api/auth/me')
  await page.getByRole('button', { name: 'تلاش دوباره', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'محصولات', exact: true })).toBeVisible()
})
