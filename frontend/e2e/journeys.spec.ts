import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { headers, login, seedName, speech } from './helpers'

test('session renews expired access and logout removes authorization', async ({
  page,
  context,
}) => {
  await login(page)
  await context.clearCookies({ name: 'access_token' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'محصولات', exact: true })).toBeVisible()
  expect((await context.cookies()).find((cookie) => cookie.name === 'access_token')?.httpOnly).toBe(
    true,
  )
  await page.goto('/profile')
  await page.getByRole('button', { name: 'خروج از حساب', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'ورود', exact: true })).toBeVisible()
  expect((await page.request.get('/api/products')).status()).toBe(401)
})

test('Jalali calendar supports keyboard selection, cancel, and focus restoration', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await login(page)
  await page.goto('/products/1/edit')
  const field = page.getByLabel('تاریخ قیمت خرید', { exact: true })
  const initial = await field.inputValue()
  await field.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'انتخاب تاریخ' })
  await expect(dialog).toBeVisible()
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([])
  const selected = dialog.getByRole('button', { pressed: true })
  await expect(selected).toBeFocused()
  const previous = await selected.getAttribute('aria-label')
  await page.keyboard.press('ArrowRight')
  await expect(dialog.getByRole('button', { pressed: true })).not.toHaveAttribute(
    'aria-label',
    previous!,
  )
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue(initial)
  await page.keyboard.press('Enter')
  await dialog.getByRole('button', { name: 'ماه قبل' }).click()
  await dialog.getByRole('button', { name: 'تأیید', exact: true }).click()
  await expect(field).not.toHaveValue(initial)
  await expect(field).toBeFocused()
})

test('Admin creates, edits, searches, exports and deletes a product', async ({ page }) => {
  await login(page)
  const name = `محصول مرورگر m${Date.now().toString(36)}`
  await page.goto('/products/new')
  await page.getByLabel('نام محصول', { exact: true }).fill(name)
  await page.getByLabel('قیمت تک', { exact: true }).fill('25000')
  await page.getByLabel('کد', { exact: true }).fill('001-Ab/آذین#%')
  await page.getByLabel('تأمین‌کننده', { exact: true }).fill('مرورگر')
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  const detail = page.url()
  await page.getByRole('link', { name: 'ویرایش', exact: true }).click()
  await page.getByLabel('قیمت تک', { exact: true }).fill('27000')
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
  await expect(page.getByText('۲۷٬۰۰۰', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'تاریخچه تغییرات' })).toBeVisible()
  await page.goto('/products')
  await page.getByLabel('جستجوی محصول', { exact: true }).fill(name)
  await expect(page.getByRole('link', { name: `جزئیات ${name}` })).toBeVisible()
  await expect(page).toHaveURL(/q=/)
  await page
    .getByRole('navigation', { name: 'ناوبری اصلی', exact: true })
    .getByRole('link', { name: 'محصولات', exact: true })
    .click()
  await expect(page.getByLabel('جستجوی محصول', { exact: true })).toHaveValue('')
  await page.goBack()
  await expect(page.getByLabel('جستجوی محصول', { exact: true })).toHaveValue(name)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'خروجی اکسل', exact: true }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^products-.*\.xlsx$/)
  expect((await readFile((await file.path())!)).subarray(0, 2).toString()).toBe('PK')
  await page.goto(detail)
  await page.getByRole('button', { name: 'حذف', exact: true }).click()
  await page.getByRole('button', { name: 'بله، حذف شود', exact: true }).click()
  await expect(page).toHaveURL(/\/products$/)
  await page.getByLabel('جستجوی محصول', { exact: true }).fill(name)
  await expect(page.getByText('محصولی با این جستجو پیدا نشد.')).toBeVisible()
})

test('Staff cannot receive, search, write, or export protected fields', async ({ page }) => {
  await login(page, 'staff')
  const response = await page.request.get('/api/products/1')
  const product = (await response.json()) as Record<string, unknown>
  expect(product).not.toHaveProperty('code')
  expect(product).not.toHaveProperty('supplier')
  expect(product).not.toHaveProperty('dollar_price')
  expect(product).toHaveProperty('purchase_price', '10000')
  await page.goto('/products/1/edit')
  await expect(page.getByLabel('کد', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('تأمین‌کننده', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('قیمت دلاری – اختیاری', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('قیمت خرید – اختیاری')).toBeVisible()
  const denied = await page.request.patch('/api/products/1', {
    headers: { ...headers, Origin: new URL(page.url()).origin },
    data: { version: product.version, code: 9 },
  })
  expect(denied.status()).toBe(403)
  const hidden = await page.request.get('/api/products?q=987654321%20شیر')
  expect(((await hidden.json()) as { items: unknown[] }).items).toEqual([])
  const history = await page.request.get('/api/products/1/history')
  expect(JSON.stringify(await history.json())).not.toMatch(/"field":"(code|supplier)"/)
  const exported = await page.request.get('/api/products/export')
  expect(exported.status()).toBe(200)
  expect(exported.headers()['content-type']).toContain('spreadsheetml')
  // The actual workbook's column exclusion is also checked with openpyxl in backend tests.
  for (const route of ['/settings', '/backups', '/bale-outbox', '/products/incomplete']) {
    expect((await page.request.get(`/api${route}`)).status()).toBe(route === '/backups' ? 404 : 403)
  }
  await page.goto('/products/new')
  const name = `محصول کارمند m${Date.now().toString(36)}`
  await page.getByLabel('نام محصول', { exact: true }).fill(name)
  await page.getByLabel('قیمت تک', { exact: true }).fill('1000')
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'ویرایش', exact: true }).click()
  await page.getByLabel('قیمت تک', { exact: true }).fill('1200')
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
  await expect(page.getByText('۱٬۲۰۰', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'حذف', exact: true }).click()
  await page.getByRole('button', { name: 'بله، حذف شود', exact: true }).click()
  await expect(page).toHaveURL(/\/products$/)
})

test('Guest sees only public prices and no session lookup', async ({ page }) => {
  const sessionCalls: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/auth/')) sessionCalls.push(request.url())
  })
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: seedName })).toBeVisible()
  const result = await page.request.get('/api/public/products')
  const first = ((await result.json()) as { items: Record<string, unknown>[] }).items[0]!
  expect(Object.keys(first).sort()).toEqual([
    'id',
    'image',
    'name',
    'retail_price',
    'wholesale_price',
  ])
  await expect(page.getByText('خرید', { exact: true })).toHaveCount(0)
  const speechAvailable = await page.evaluate(() => {
    const scope = window as unknown as Record<string, unknown>
    return (
      window.isSecureContext && Boolean(scope.SpeechRecognition ?? scope.webkitSpeechRecognition)
    )
  })
  if (speechAvailable) await expect(page.getByRole('button', { name: 'جستجوی صوتی' })).toBeVisible()
  else await expect(page.getByRole('button', { name: 'جستجوی صوتی' })).toHaveCount(0)
  expect(sessionCalls).toEqual([])
  expect((await page.request.get('/api/products/export')).status()).toBe(401)
})

test('manual encrypted backup, S3 settings masking, and browser download', async ({ page }) => {
  await login(page, 'developer')
  await page.goto('/developer/settings')
  await page.getByLabel('مدت نگه‌داری نسخه‌ها (روز)').fill('14')
  await page.getByLabel('نشانی سرویس S3').fill('https://s3.example.test')
  await page.getByLabel('نام مخزن (Bucket)').fill('test-backups')
  await page.getByLabel('کلید دسترسی S3', { exact: true }).fill('e2e-access')
  await page.getByLabel('کلید محرمانه S3').fill('e2e-secret')
  await page.getByLabel('ارسال نسخه رمزگذاری‌شده به فضای ابری').check()
  await page.getByRole('button', { name: 'ذخیره تنظیمات پشتیبان' }).click()
  await expect(page.getByText('تنظیمات پشتیبان ذخیره شد.')).toBeVisible()
  await expect(page.getByLabel('کلید محرمانه S3')).toHaveValue('********')
  await page.goto('/developer/backups')
  await expect(page.getByRole('button', { name: 'پشتیبان‌گیری اکنون' })).toBeEnabled()
  await page.getByRole('button', { name: 'پشتیبان‌گیری اکنون' }).click()
  await expect(page.getByText('درخواست دستی · آماده دریافت').first()).toBeVisible({
    timeout: 45000,
  })
  await expect(page.getByText('ارسال شد', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  const download = page.waitForEvent('download')
  await page
    .getByRole('button', { name: /^دریافت فایل/ })
    .first()
    .click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.tar\.gz\.gpg$/)
  const bytes = await readFile((await file.path())!)
  expect(bytes.length).toBeGreaterThan(100)
  expect(bytes.subarray(0, 2)).not.toEqual(Buffer.from([0x1f, 0x8b]))
  expect(bytes.includes(Buffer.from(seedName))).toBe(false)
  await expect(page.getByRole('button', { name: 'حذف پشتیبان' }).first()).toBeDisabled()
  await expect(page.getByRole('button', { name: 'بازیابی محلی' }).first()).toBeDisabled()
})

test('offline retains form values and recovers online', async ({ page, context }) => {
  await login(page)
  await page.goto('/products/new')
  await page.getByLabel('نام محصول', { exact: true }).fill('ورودی حفظ‌شده')
  await context.setOffline(true)
  await expect(page.getByRole('status')).toContainText('اتصال اینترنت قطع است')
  await expect(page.getByLabel('نام محصول', { exact: true })).toHaveValue('ورودی حفظ‌شده')
  await context.setOffline(false)
  await expect(page.getByText(/اتصال اینترنت قطع است/)).toHaveCount(0)
  await expect(page.getByLabel('نام محصول', { exact: true })).toHaveValue('ورودی حفظ‌شده')
})

for (const denied of [false, true]) {
  test(`speech recognition ${denied ? 'denied' : 'recognized'} stays deterministic`, async ({
    page,
  }) => {
    await speech(page, denied)
    await login(page)
    await page.getByRole('button', { name: 'جستجوی صوتی', exact: true }).click()
    if (denied) await expect(page.getByRole('alert')).toContainText('دسترسی به میکروفون داده نشد')
    else {
      await expect(page.getByLabel('جستجوی محصول', { exact: true })).toHaveValue('شیر کم چرب')
      await expect(page.getByRole('link', { name: `جزئیات ${seedName}` })).toBeVisible()
    }
  })
}
