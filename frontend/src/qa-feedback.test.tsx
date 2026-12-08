import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { VoiceButton } from './components/VoiceButton'
import { renderApp } from './test/render'
import { admin, serve, notAuthenticated } from './test/server'
import { searchReady, SEARCH_HINT } from './search'

it('needs at least two trimmed characters before searching (D209)', () => {
  expect(searchReady('')).toBe(true) // empty browses everything
  expect(searchReady('   ')).toBe(true)
  expect(searchReady('ع')).toBe(false)
  expect(searchReady('  ع  ')).toBe(false)
  expect(searchReady('عس')).toBe(true)
  expect(searchReady('شیر')).toBe(true)
})

it.each([
  ['/products', 'GET /products'],
  ['/catalog', 'GET /public/products'],
])('sends no request for one character at %s (D209)', async (route, endpoint) => {
  const calls = serve({
    'GET /auth/me': { status: 200, data: admin },
    'GET /products': { status: 200, data: { items: [], next_cursor: null } },
    'GET /public/products': { status: 200, data: { items: [], next_cursor: null } },
  })
  renderApp(route)
  const input = await screen.findByRole('searchbox')
  await waitFor(() => expect(calls).toContain(endpoint))
  const before = calls.filter((call) => call === endpoint).length
  fireEvent.change(input, { target: { value: ' ع ' } })
  expect(await screen.findByText(SEARCH_HINT)).toBeVisible()
  await new Promise((resolve) => setTimeout(resolve, 400)) // past the 300 ms debounce
  expect(calls.filter((call) => call === endpoint)).toHaveLength(before)
  fireEvent.change(input, { target: { value: 'عس' } })
  await waitFor(() => expect(calls.filter((call) => call === endpoint).length).toBe(before + 1))
  expect(screen.queryByText(SEARCH_HINT)).not.toBeInTheDocument()
})

it.each([
  ['/products', 'GET /products'],
  ['/catalog', 'GET /public/products'],
])('searches one partial word and several words at %s (D208)', async (route, endpoint) => {
  const calls = serve({
    'GET /auth/me': { status: 200, data: admin },
    'GET /products': { status: 200, data: { items: [], next_cursor: null } },
    'GET /public/products': { status: 200, data: { items: [], next_cursor: null } },
  })
  renderApp(route)
  const input = await screen.findByRole('searchbox')
  await waitFor(() => expect(calls).toContain(endpoint))
  const before = calls.length
  fireEvent.change(input, { target: { value: 'عس' } })
  await waitFor(() => expect(calls.length).toBeGreaterThan(before))
  const afterOneWord = calls.length
  fireEvent.change(input, { target: { value: 'شیر کم' } })
  await waitFor(() => expect(calls.length).toBeGreaterThan(afterOneWord))
  expect(screen.queryByText(/حداقل دو کلمه/)).not.toBeInTheDocument()
})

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
