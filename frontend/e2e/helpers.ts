import { expect, type Page } from '@playwright/test'

export const seedName = 'شیر کم چرب آزمایشی'
export const headers = { 'X-Requested-With': 'XMLHttpRequest' }

export async function login(page: Page, role = 'admin', origin?: string) {
  // Verify readiness through the same reverse proxy and real API used by the browser.
  await expect
    .poll(
      async () => {
        try {
          return (await page.request.get('/api/health')).status()
        } catch {
          return 0
        }
      },
      { timeout: 60000 },
    )
    .toBe(200)
  await page.goto(origin ? new URL('/products', origin).href : '/products')
  await page.getByLabel('نام کاربری', { exact: true }).fill(`e2e-${role}`)
  await page.getByLabel('رمز عبور', { exact: true }).fill('E2ePassw0rd!')
  await page.getByRole('button', { name: 'ورود', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'محصولات', exact: true })).toBeVisible()
}

export async function theme(page: Page, dark: boolean) {
  await page.evaluate((value) => {
    document.documentElement.classList.toggle('dark', value)
    localStorage.setItem('store-inventory-theme', value ? 'dark' : 'light')
  }, dark)
}

export async function noOverflow(page: Page) {
  const width = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(width, `horizontal overflow on ${page.url()}`).toBeLessThanOrEqual(1)
}

export async function speech(page: Page, denied = false) {
  await page.addInitScript((deny) => {
    class Recognition {
      lang = ''
      onresult: ((event: { results: { transcript: string }[][] }) => void) | null = null
      onerror: ((event: { error: string }) => void) | null = null
      onend: (() => void) | null = null
      start() {
        setTimeout(() => {
          if (deny) this.onerror?.({ error: 'not-allowed' })
          else this.onresult?.({ results: [[{ transcript: 'شیر کم چرب' }]] })
          this.onend?.()
        }, 20)
      }
      abort() {
        this.onend?.()
      }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition, configurable: true })
  }, denied)
}
