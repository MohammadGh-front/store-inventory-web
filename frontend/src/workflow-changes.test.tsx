import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { faDigits } from './format'
import { todayJalali } from './jalali'
import { renderApp } from './test/render'
import { admin, developer, serve, staff, type Reply } from './test/server'

const ok = (data?: unknown): Reply => ({ status: 200, data })
const item = {
  id: 1,
  name: 'دکمه',
  code: 'code',
  supplier: 'supplier',
  purchase_price: null,
  dollar_price: '$7',
  purchase_price_date: null,
  retail_price: '1000',
  wholesale_price: null,
  image: null,
  version: 1,
  created_at: '',
  updated_at: '',
}

for (const editing of [false, true])
  for (const privileged of [false, true]) {
    it(`keeps exact existing form fields/order and nullable rules: edit=${editing}, privileged=${privileged}`, async () => {
      serve({ 'GET /auth/me': ok(privileged ? admin : staff), 'GET /products/1': ok(item) })
      renderApp(editing ? '/products/1/edit' : '/products/new')
      await screen.findByLabelText('نام محصول')
      const labels = Array.from(document.querySelectorAll('form label'))
        .filter((el) =>
          [
            'name',
            'code',
            'supplier',
            'purchase_price_date',
            'dollar_price',
            'purchase_price',
            'retail_price',
            'wholesale_price',
          ].includes(el.getAttribute('for') ?? ''),
        )
        .map((el) => el.textContent?.trim())
      expect(labels).toEqual([
        'نام محصول',
        ...(privileged ? ['کد', 'تأمین‌کننده'] : []),
        'تاریخ',
        ...(privileged ? ['قیمت دلار'] : []),
        'قیمت خرید',
        'قیمت تک',
        'قیمت عمده',
      ])
      expect(screen.getByLabelText('تاریخ')).toHaveValue(faDigits(todayJalali()))
      expect(screen.getByLabelText('قیمت خرید')).not.toBeRequired()
      expect(screen.getByLabelText('قیمت عمده')).not.toBeRequired()
      expect(screen.getByLabelText('قیمت تک')).not.toBeRequired()
      expect(document.querySelector('form')).not.toHaveTextContent('اختیاری')
      if (privileged) expect(screen.getByLabelText('قیمت دلار')).toHaveValue(editing ? '$7' : '')
      else expect(screen.queryByLabelText('قیمت دلار')).not.toBeInTheDocument()
    })
  }

it('resets paging on sort changes and preserves sorting during search', async () => {
  const calls: Record<string, unknown>[] = []
  serve({
    'GET /auth/me': ok(admin),
    'GET /products': (config) => {
      const params = config.params as Record<string, unknown>
      calls.push(params)
      return ok({ items: [item], next_cursor: params.cursor ? null : 'next' })
    },
  })
  renderApp('/products')
  fireEvent.click(await screen.findByRole('button', { name: 'نمایش بیشتر' }))
  await waitFor(() => expect(calls.at(-1)?.cursor).toBe('next'))
  const sort = screen.getByLabelText('مرتب‌سازی')
  fireEvent.change(sort, { target: { value: 'name' } })
  await waitFor(() => expect(calls.at(-1)?.sort).toBe('name'))
  expect(calls.at(-1)?.cursor).toBeUndefined()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'دکمه' } })
  await waitFor(() => expect(calls.at(-1)?.q).toBe('دکمه'))
  expect(calls.at(-1)?.sort).toBe('name')
  fireEvent.change(sort, { target: { value: 'recent' } })
  await waitFor(() => expect(calls.at(-1)?.sort).toBe('recent'))
  fireEvent.change(sort, { target: { value: 'name' } })
  await waitFor(() => expect(calls.at(-1)?.sort).toBe('name'))
  expect(calls.at(-1)?.cursor).toBeUndefined()
})

it('shows missing-image count and empty state without row badges', async () => {
  let present = true
  serve({
    'GET /auth/me': ok(admin),
    'GET /products/incomplete': () =>
      ok({ items: present ? [item] : [], total: present ? 1 : 0, next_cursor: null }),
  })
  const { queryClient } = renderApp('/incomplete-products?reason=image')
  await screen.findByText('۱ محصول بدون عکس')
  expect(
    within(screen.getByRole('group', { name: 'نمایش محصولات ناقص' }))
      .getAllByRole('button')
      .map((button) => button.textContent?.trim()),
  ).toEqual(['قیمت', 'کد', 'تأمین‌کننده', 'بدون عکس'])
  expect(
    within(screen.getByRole('list', { name: 'محصولات ناقص' })).queryByText('بدون عکس'),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'نمایش' })).toHaveValue('image')
  present = false
  await queryClient.invalidateQueries()
  await screen.findByText('همه محصولات عکس دارند')
})

it('allows Super Admin identity edits with clear conflicts and a restricted payload', async () => {
  let account = {
    id: 2,
    username: 'ordinary',
    display_name: 'قدیمی',
    role: 'staff',
    is_active: true,
  }
  const bodies: unknown[] = []
  serve({
    'GET /auth/me': ok({ ...developer, role: 'super_admin' }),
    'GET /users': () => ok([account]),
    'PATCH /users/2': (config) => {
      const body = JSON.parse(config.data as string) as { username: string; display_name: string }
      bodies.push(body)
      if (body.username === 'taken')
        return { status: 409, data: { detail: { code: 'username_taken' } } }
      account = { ...account, ...body }
      return ok(account)
    },
  })
  renderApp('/users')
  fireEvent.click(await screen.findByRole('button', { name: 'ویرایش حساب ordinary' }))
  const form = screen.getByRole('form', { name: 'ویرایش حساب ordinary' })
  fireEvent.change(within(form).getByLabelText('نام کاربری'), { target: { value: 'taken' } })
  fireEvent.click(within(form).getByRole('button', { name: 'ذخیره تغییرات' }))
  await screen.findByText('این نام کاربری قبلاً ثبت شده است.')
  fireEvent.change(within(form).getByLabelText('نام کاربری'), { target: { value: 'renamed' } })
  fireEvent.change(within(form).getByLabelText('نام نمایشی'), { target: { value: 'تازه' } })
  fireEvent.click(within(form).getByRole('button', { name: 'ذخیره تغییرات' }))
  await screen.findByText('اطلاعات حساب ذخیره شد.')
  expect(bodies.at(-1)).toEqual({ username: 'renamed', display_name: 'تازه' })
  await screen.findByRole('button', { name: 'ویرایش حساب renamed' })
})

it('keeps Developer API management without showing identity edit controls', async () => {
  serve({
    'GET /auth/me': ok(developer),
    'GET /users': ok([
      { id: 2, username: 'clerk', display_name: 'کارمند', role: 'staff', is_active: true },
    ]),
  })
  renderApp('/users')
  await screen.findByText('کارمند')
  expect(screen.queryByRole('button', { name: /ویرایش حساب/ })).not.toBeInTheDocument()
})
