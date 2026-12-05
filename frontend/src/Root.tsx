import { Route, Routes } from 'react-router'
import { lazy, Suspense } from 'react'
import { CatalogPage } from './pages/CatalogPage'

const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'))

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
          <Suspense
            fallback={
              <p role="status" className="p-6">
                در حال بارگذاری…
              </p>
            }
          >
            <AuthenticatedApp />
          </Suspense>
        }
      />
    </Routes>
  )
}
