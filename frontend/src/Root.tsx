import { Route, Routes } from 'react-router'
import App from './App'
import { AuthProvider } from './AuthProvider'
import { CatalogPage } from './pages/CatalogPage'

/**
 * The guest catalog stands outside the signed-in app (D88): a visitor there has no
 * account, so no session is looked up for them. Everything else needs one.
 */
export function Root() {
  return (
    <Routes>
      <Route path="/catalog" element={<CatalogPage />} />
      <Route
        path="*"
        element={
          <AuthProvider>
            <App />
          </AuthProvider>
        }
      />
    </Routes>
  )
}
