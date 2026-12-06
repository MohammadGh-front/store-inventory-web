import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { VoiceButton } from './components/VoiceButton'
import { renderApp } from './test/render'
import { admin, serve, notAuthenticated } from './test/server'
import { searchAllowed, searchWordCount, SEARCH_HINT } from './search'

it('counts words after removing invisible marks and distinguishes browsing from one-word searches', () => {
  expect(searchAllowed('')).toBe(true)
  expect(searchAllowed(' \u200f ')).toBe(true)
  expect(searchAllowed('شیر')).toBe(false)
  expect(searchAllowed('کم‌چرب')).toBe(false)
  expect(searchWordCount(' شیر\t\n کم‌چرب ')).toBe(2)
  expect(searchAllowed(' شیر\tکم‌چرب ')).toBe(true)
})

it.each(['/products?q=شیر', '/catalog'])(
  'does not request single-word results at %s',
  async (route) => {
    const calls = serve({
      'GET /auth/me': { status: 200, data: admin },
      'GET /products': { status: 200, data: { items: [], next_cursor: null } },
      'GET /public/products': { status: 200, data: { items: [], next_cursor: null } },
    })
    renderApp(route)
    const input = await screen.findByRole('searchbox')
    fireEvent.change(input, { target: { value: 'شیر' } })
    expect(await screen.findByText(SEARCH_HINT)).toBeVisible()
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(calls.filter((call) => call === 'GET /products')).toHaveLength(0)
    expect(calls.filter((call) => call === 'GET /public/products').length).toBeLessThanOrEqual(1)
    fireEvent.change(input, { target: { value: 'شیر کم' } })
    await waitFor(() =>
      expect(calls).toContain(
        route.startsWith('/products') ? 'GET /products' : 'GET /public/products',
      ),
    )
  },
)

it('preserves a product form when a phone loses connectivity during refresh', async () => {
  serve({
    'GET /auth/me': { status: 200, data: admin },
    'POST /products': notAuthenticated,
    'POST /auth/refresh': { status: 503 },
  })
  renderApp('/products/new')
  fireEvent.change(await screen.findByLabelText('نام محصول'), {
    target: { value: 'محصول آزمایشی' },
  })
  fireEvent.change(screen.getByLabelText('قیمت تک'), { target: { value: '1000' } })
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  await screen.findByRole('alert')
  expect(screen.getByLabelText('نام محصول')).toHaveValue('محصول آزمایشی')
  expect(screen.queryByRole('heading', { name: 'ورود' })).not.toBeInTheDocument()
})

it('never offers speech recognition on an insecure origin even when the API exists', async () => {
  const recognition = vi.fn()
  vi.stubGlobal('SpeechRecognition', recognition)
  vi.stubGlobal('isSecureContext', false)
  try {
    const { render } = await import('@testing-library/react')
    render(<VoiceButton onText={vi.fn()} onProblem={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'جستجوی صوتی' })).not.toBeInTheDocument()
    expect(recognition).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})
