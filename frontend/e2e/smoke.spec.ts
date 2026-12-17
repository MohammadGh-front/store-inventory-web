import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { login, noOverflow, seedName, theme } from './helpers'

test('public catalog and role boundaries @smoke', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, 'staff')
  await expect(page.getByRole('link', { name: `جزئیات ${seedName}` })).toBeVisible()
  for (const route of ['/settings', '/bale-outbox', '/incomplete-products']) {
    await page.goto(route)
    await expect(page.getByText('شما به این بخش دسترسی ندارید')).toBeVisible()
  }
  for (const route of ['/backups', '/developer', '/developer/backups']) {
    await page.goto(route)
    await expect(page.getByRole('heading', { name: 'صفحه پیدا نشد' })).toBeVisible()
  }
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: seedName })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByText('تأمین‌کننده محرمانه')).toHaveCount(0)
  await noOverflow(page)
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(scan.violations).toEqual([])
})

test('mobile drawer contains and restores keyboard focus @smoke', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page)
  await theme(page, true)
  const trigger = page.getByRole('button', { name: 'باز کردن منوی کاربری' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'منوی کاربری' })
  const close = dialog.getByRole('button', { name: 'بستن منوی کاربری' })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button', { name: 'خروج', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(scan.violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Tab')
})
