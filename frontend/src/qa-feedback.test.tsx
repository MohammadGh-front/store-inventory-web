import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { VoiceButton } from './components/VoiceButton'
import { renderApp } from './test/render'
import { admin, serve, notAuthenticated } from './test/server'
import { searchTerm } from './search'

it('ignores fewer than two trimmed characters (D209)', () => {
  expect(searchTerm('')).toBe('')
  expect(searchTerm('   ')).toBe('')
  expect(searchTerm('ع')).toBe('')
  expect(searchTerm('  ع  ')).toBe('')
  expect(searchTerm(' عس ')).toBe('عس')
  expect(searchTerm('شیر کم')).toBe('شیر کم')
})

it.each([
  ['/products', 'GET /products'],
  ['/catalog', 'GET /public/products'],
])(
  'one character keeps the full list with no request or message at %s (D209)',
  async (route, endpoint) => {
    const calls = serve({
      'GET /auth/me': { status: 200, data: admin },
      'GET /products': {
        status: 200,
        data: { items: [{ id: 1, name: 'عسلی', retail_price: 1000 }], next_cursor: null },
      },
      'GET /public/products': {
        status: 200,
        data: { items: [{ id: 1, name: 'عسلی', retail_price: 1000 }], next_cursor: null },
      },
    })
    renderApp(route)
    const input = await screen.findByRole('searchbox')
    expect(await screen.findByText('عسلی')).toBeVisible()
    const count = () => calls.filter((call) => call === endpoint).length
    const before = count()
    fireEvent.change(input, { target: { value: ' ع ' } })
    await new Promise((resolve) => setTimeout(resolve, 400)) // past the 300 ms debounce
    expect(count()).toBe(before)
    expect(screen.getByText('عسلی')).toBeVisible()
    expect(screen.queryByText(/حداقل/)).not.toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'عس' } })
    await waitFor(() => expect(count()).toBe(before + 1))
  },
)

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
