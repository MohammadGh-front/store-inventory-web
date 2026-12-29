import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderApp } from './test/render'
import { admin, serve } from './test/server'

it('keeps the reference empty card action-free and sorting/search wired to the API', async () => {
  const requests: Record<string, unknown>[] = []
  serve({
    'GET /auth/me': { status: 200, data: admin },
    'GET /products': (config) => {
      requests.push(config.params as Record<string, unknown>)
      return { status: 200, data: { items: [], next_cursor: null } }
    },
  })
  renderApp('/products')
  const card = await screen.findByRole('region', { name: 'هنوز محصولی ثبت نشده است.' })
  expect(within(card).queryByRole('link')).not.toBeInTheDocument()
  expect(within(card).queryByRole('button')).not.toBeInTheDocument()
  expect(
    within(screen.getByRole('main')).queryByRole('link', { name: 'افزودن محصول' }),
  ).not.toBeInTheDocument()
  expect(screen.queryByText('آخرین تغییرات', { exact: true })).not.toBeInTheDocument()
  expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'جستجو')
  fireEvent.change(screen.getByLabelText('مرتب‌سازی'), { target: { value: 'name' } })
  await waitFor(() => expect(requests.at(-1)?.sort).toBe('name'))
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'مداد' } })
  await waitFor(() => expect(requests.at(-1)).toMatchObject({ q: 'مداد', sort: 'name' }))
})
