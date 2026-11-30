import '@fontsource/vazirmatn/400.css'
import '@fontsource/vazirmatn/500.css'
import '@fontsource/vazirmatn/600.css'
import '@fontsource/vazirmatn/700.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { errorDetail } from './api'
import { AuthProvider } from './AuthProvider'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('عنصر اصلی برنامه پیدا نشد')

// Retry once, and only when the server could not be reached: an answer such as
// "not found" will not change, and the API client already renews an expired session.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) => failures < 1 && errorDetail(error).code === 'network_error',
    },
  },
})

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)
