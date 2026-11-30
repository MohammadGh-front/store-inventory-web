import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import App from '../App'
import { AuthProvider } from '../AuthProvider'

/** Render the whole app at `path`, wired as in `main.tsx` but without retries. */
export function renderApp(path: string, { strict = false } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const app = (
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>
  )
  return { ...render(strict ? <StrictMode>{app}</StrictMode> : app), queryClient }
}
