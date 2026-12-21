import { fireEvent, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderApp } from './test/render'
import { admin, developer, serve, staff } from './test/server'

const superAdmin = {
  ...admin,
  role: 'super_admin' as const,
  permissions: [...admin.permissions, 'account:manage'],
}

it.each([admin, superAdmin, developer, staff])(
  'keeps core mobile tabs and role-safe search for $role',
  async (user) => {
    serve({
      'GET /auth/me': { status: 200, data: user },
      'GET /products': { status: 200, data: { items: [], next_cursor: null } },
    })
    renderApp('/products')
    const search = await screen.findByRole('searchbox')
    expect(search).toHaveAttribute(
      'placeholder',
      user.role === 'staff' ? 'نام یا قیمت محصول' : 'نام، قیمت، کد یا تأمین‌کننده',
    )
    const bottom = within(screen.getByRole('navigation', { name: 'ناوبری پایین' }))
    expect(bottom.getAllByRole('link').map((link) => link.textContent)).toEqual(
      user.role === 'staff'
        ? ['داشبورد', 'محصولات']
        : ['داشبورد', 'محصولات', 'محصولات ناقص', 'تنظیمات'],
    )
    expect(bottom.queryByRole('link', { name: 'مدیریت کاربران' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن منوی کاربری' }))
    const drawer = within(screen.getByRole('dialog', { name: 'منوی کاربری' }))
    if (user.permissions.includes('account:manage')) {
      expect(drawer.getByRole('link', { name: 'مدیریت کاربران' })).toHaveAttribute('href', '/users')
    } else {
      expect(drawer.queryByRole('link', { name: 'مدیریت کاربران' })).not.toBeInTheDocument()
    }
  },
)
