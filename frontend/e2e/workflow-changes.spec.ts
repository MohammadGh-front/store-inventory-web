import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { PNG } from 'pngjs'
import { noOverflow, theme } from './helpers'

for (const width of [320, 390, 1280])
  for (const dark of [false, true]) {
    test(`five-change workflow ${width}px ${dark ? 'dark' : 'light'}`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(90000)
      await page.setViewportSize({ width, height: 844 })
      let role = 'super_admin'
      let missing = true
      let account = {
        id: 2,
        username: 'ordinary',
        display_name: 'قدیمی',
        role: 'staff',
        is_active: true,
      }
      const calls: { sort: string | null; q: string | null; cursor: string | null }[] = []
      const product = {
        id: 42,
        name: 'دکمه آزمایشی',
        code: 'm36',
        supplier: 'فروشنده',
        purchase_price: '1000',
        purchase_price_date: '1402/01/15',
        dollar_price: '$7',
        retail_price: '2000',
        wholesale_price: null,
        image: null,
        version: 1,
      }
      await page.route('**/api/**', async (route) => {
        const request = route.request()
        const url = new URL(request.url())
        const path = url.pathname
        if (path === '/api/auth/me')
          return route.fulfill({
            json: {
              username: 'manager',
              display_name: 'مدیر',
              role,
              must_change_password: false,
              hidden_fields: [],
              permissions: [
                'product:read',
                'product:write',
                'product:incomplete',
                'product:export',
                'settings:manage',
                'account:manage',
              ],
            },
          })
        if (path === '/api/products') {
          calls.push({
            sort: url.searchParams.get('sort'),
            q: url.searchParams.get('q'),
            cursor: url.searchParams.get('cursor'),
          })
          return route.fulfill({
            json: {
              items: [{ ...product, id: url.searchParams.has('cursor') ? 43 : 42 }],
              next_cursor: url.searchParams.has('cursor') ? null : 'next',
            },
          })
        }
        if (path === '/api/products/incomplete')
          return route.fulfill({
            json: {
              items: url.searchParams.get('reason') === 'image' && missing ? [product] : [],
              total: url.searchParams.get('reason') === 'image' && missing ? 1 : 0,
              next_cursor: null,
            },
          })
        if (path === '/api/products/42') return route.fulfill({ json: product })
        if (path === '/api/products/42/image' && request.method() === 'PUT') {
          missing = false
          return route.fulfill({ json: { ...product, image: '/api/media/test.webp' } })
        }
        if (path === '/api/users') return route.fulfill({ json: [account] })
        if (path === '/api/users/2' && request.method() === 'PATCH') {
          const body = request.postDataJSON() as { username: string; display_name: string }
          expect(Object.keys(body).sort()).toEqual(['display_name', 'username'])
          if (body.username === 'taken')
            return route.fulfill({ status: 409, json: { detail: { code: 'username_taken' } } })
          account = { ...account, ...body }
          return route.fulfill({ json: account })
        }
        return route.fulfill({ status: 404, json: { detail: { code: 'not_found' } } })
      })
      await page.goto('/products/new')
      await expect(page.getByLabel('نام محصول', { exact: true })).toBeVisible()
      await theme(page, dark)
      const fields = [
        'name',
        'code',
        'supplier',
        'purchase_price_date',
        'dollar_price',
        'purchase_price',
        'retail_price',
        'wholesale_price',
      ]
      expect(
        await page
          .locator('form label')
          .evaluateAll(
            (labels, ids) =>
              labels
                .filter((label) => ids.includes(label.getAttribute('for') ?? ''))
                .map((label) => label.textContent?.trim()),
            fields,
          ),
      ).toEqual([
        'نام محصول',
        'کد',
        'تأمین‌کننده',
        'تاریخ',
        'قیمت دلار',
        'قیمت خرید',
        'قیمت تک',
        'قیمت عمده',
      ])
      await expect(page.locator('form')).not.toContainText('اختیاری')
      await noOverflow(page)
      await page.screenshot({ path: testInfo.outputPath('form.png'), fullPage: true })
      await page.goto('/products')
      const sorting = page.getByLabel('مرتب‌سازی')
      await sorting.focus()
      await sorting.press('ArrowDown')
      await expect(sorting).toHaveValue('name')
      await expect(sorting).toHaveAttribute('title', 'مرتب‌سازی: الفبا')
      await expect(page.locator('#products-sort-caption')).toHaveCount(0)
      await sorting.focus()
      expect(await sorting.locator('..').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe(
        'none',
      )
      await expect.poll(() => calls.at(-1)?.sort).toBe('name')
      await page.getByRole('button', { name: 'نمایش بیشتر' }).click()
      await expect.poll(() => calls.at(-1)?.cursor).toBe('next')
      await page.getByRole('searchbox').fill('دکمه')
      await expect.poll(() => calls.at(-1)?.q).toBe('دکمه')
      expect(calls.at(-1)?.sort).toBe('name')
      expect(calls.at(-1)?.cursor).toBeNull()
      await noOverflow(page)
      await page.screenshot({ path: testInfo.outputPath('sort.png') })
      await page.goto('/incomplete-products')
      if (width >= 1024)
        await page.getByRole('combobox', { name: 'نمایش', exact: true }).selectOption('image')
      else await page.getByRole('button', { name: 'بدون عکس', exact: true }).click()
      await expect(page.getByText('۱ محصول بدون عکس')).toBeVisible()
      await expect(
        page.getByRole('list', { name: 'محصولات ناقص' }).getByText('بدون عکس'),
      ).toHaveCount(0)
      await noOverflow(page)
      await page.screenshot({ path: testInfo.outputPath('image-filter.png') })
      await page.getByRole('link', { name: `تکمیل ${product.name}` }).click()
      await expect(page.getByLabel('قیمت دلار', { exact: true })).toHaveValue('$7')
      await page.locator('#image').setInputFiles({
        name: 'image.png',
        mimeType: 'image/png',
        buffer: PNG.sync.write(new PNG({ width: 10, height: 10 })),
      })
      await page.getByRole('button', { name: 'ذخیره', exact: true }).click()
      await expect(page).toHaveURL(/incomplete-products\?reason=image$/)
      await expect(
        page.getByText(width >= 1024 ? 'همه محصولات عکس دارند.' : 'همه محصولات عکس دارند', {
          exact: true,
        }),
      ).toBeVisible()
      await page.goto('/users')
      const edit = page.getByRole('button', { name: 'ویرایش حساب ordinary' })
      const remove = page.getByRole('button', { name: 'حذف حساب ordinary' })
      const editBox = (await edit.boundingBox())!
      const removeBox = (await remove.boundingBox())!
      expect(editBox.y).toBe(removeBox.y)
      const actions = edit.locator('..')
      await expect(actions.getByRole('button')).toHaveCount(2)
      await noOverflow(page)
      await page.screenshot({ path: testInfo.outputPath('account-actions.png') })
      await page.getByRole('button', { name: 'ویرایش حساب ordinary' }).click()
      const form = page.getByRole('form', { name: 'ویرایش حساب ordinary' })
      await form.getByLabel('نام کاربری', { exact: true }).fill('taken')
      await form.getByRole('button', { name: 'ذخیره تغییرات' }).click()
      await expect(page.getByRole('alert')).toHaveText('این نام کاربری قبلاً ثبت شده است.')
      await form.getByLabel('نام کاربری', { exact: true }).fill('renamed')
      await form.getByLabel('نام نمایشی', { exact: true }).fill('نام تازه')
      await noOverflow(page)
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
        ).violations,
      ).toEqual([])
      await page.screenshot({ path: testInfo.outputPath('account-edit.png') })
      await form.getByRole('button', { name: 'ذخیره تغییرات' }).click()
      await expect(page.getByText('اطلاعات حساب ذخیره شد.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'ویرایش حساب renamed' })).toBeVisible()
      role = 'developer'
      await page.reload()
      await expect(page.getByRole('list', { name: 'کاربران' })).toBeVisible()
      await expect(page.getByRole('button', { name: /ویرایش حساب/ })).toHaveCount(0)
    })
  }
