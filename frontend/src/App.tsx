import { useEffect, type ReactNode } from 'react'
import { matchPath, Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './auth-context'
import { AppShell } from './components/AppShell'
import { AuthLayout } from './components/AuthLayout'
import { pages, type Page } from './navigation'
import { BaleOutboxPage } from './pages/BaleOutboxPage'
import { DeveloperPage } from './pages/DeveloperPage'
import { ChangePasswordPage, ForcedPasswordChangePage } from './pages/ChangePasswordPage'
import { DashboardPage } from './pages/DashboardPage'
import { IncompleteProductsPage } from './pages/IncompleteProductsPage'
import { LoginPage } from './pages/LoginPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { ProductFormPage } from './pages/ProductFormPage'
import { ProductsPage } from './pages/ProductsPage'
import { ProfilePage } from './pages/ProfilePage'
import { SettingsPage } from './pages/SettingsPage'
import { UsersPage } from './pages/UsersPage'

const NO_ACCESS_TITLE = 'عدم دسترسی'

// Pages that exist so far; the rest of `pages` still shows the under-construction notice.
const implemented: Record<string, ReactNode> = {
  '/': <DashboardPage />,
  '/profile': <ProfilePage />,
  '/change-password': <ChangePasswordPage />,
  '/products': <ProductsPage />,
  '/products/new': <ProductFormPage />,
  '/products/:id': <ProductDetailPage />,
  '/products/:id/edit': <ProductFormPage />,
  '/incomplete-products': <IncompleteProductsPage />,
  '/settings': <SettingsPage />,
  '/users': <UsersPage />,
  '/bale-outbox': <BaleOutboxPage />,
}

// Forms keep the immersive mobile layout (D87) and desktop sidebar (D218).
const fullScreen = new Set(['/products/new', '/products/:id/edit'])

export default function App() {
  const { state, can, retrySession } = useAuth()
  const location = useLocation()
  const { pathname } = location
  const here = pathname + location.search
  const from = (location.state as { from?: string } | null)?.from
  const page = pages.find((candidate) => matchPath({ path: candidate.path, end: true }, pathname))
  const mustChangePassword = state.status === 'authenticated' && state.user.must_change_password
  const developerRoute = pathname === '/developer' || pathname.startsWith('/developer/')
  const developerAllowed =
    state.status === 'authenticated' && state.user.role === 'developer' && can('developer:manage')

  let title = 'صفحه پیدا نشد'
  if (state.status === 'loading') title = 'در حال بارگذاری'
  else if (state.status === 'unavailable') title = 'ارتباط با سرور'
  else if (developerRoute && !developerAllowed) title = 'صفحه پیدا نشد'
  else if (state.status === 'anonymous') title = 'ورود'
  else if (developerRoute) title = 'پنل توسعه‌دهنده'
  else if (mustChangePassword) title = 'تغییر رمز عبور'
  else if (page) title = can(page.permission) ? page.title : NO_ACCESS_TITLE

  useEffect(() => {
    document.title = `${title} | آذین شاپ`
  }, [title])
  useEffect(() => {
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.append(robots)
    return () => robots.remove()
  }, [])

  if (state.status === 'loading') {
    return (
      <p role="status" className="flex min-h-dvh items-center justify-center text-sm">
        در حال بارگذاری…
      </p>
    )
  }

  if (developerRoute && !developerAllowed) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <PlaceholderPage title="صفحه پیدا نشد" variant="notFound" />
      </main>
    )
  }

  if (state.status === 'anonymous') {
    // Every address shows the login page to visitors who are not signed in (D130).
    if (pathname === '/login') return <LoginPage />
    // Remember where the visitor was going, except after an explicit logout (D133).
    return <Navigate to="/login" replace state={state.signedOut ? null : { from: here }} />
  }

  if (state.status === 'unavailable') {
    return (
      <AuthLayout title="ارتباط با سرور">
        <p role="alert" className="form-error mt-6">
          بررسی نشست انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.
        </p>
        <button type="button" className="primary-button mt-4" onClick={retrySession}>
          تلاش دوباره
        </button>
      </AuthLayout>
    )
  }

  if (mustChangePassword) {
    if (pathname === '/change-password') return <ForcedPasswordChangePage />
    const target = pathname === '/login' ? from : here
    return <Navigate to="/change-password" replace state={{ from: target }} />
  }

  if (pathname === '/login') return <Navigate to={from ?? '/'} replace />

  if (developerRoute)
    return (
      <AppShell title={title}>
        <DeveloperPage />
      </AppShell>
    )

  function element(candidate: Page): ReactNode {
    // Hiding a link is not enough: a typed address gets the no-access page (D132).
    // The API refuses the data with 403 regardless.
    if (!can(candidate.permission)) {
      return (
        <AppShell title={title}>
          <PlaceholderPage title={NO_ACCESS_TITLE} variant="noAccess" />
        </AppShell>
      )
    }
    const content = implemented[candidate.path] ?? <PlaceholderPage title={candidate.title} />
    return (
      <AppShell title={title} immersive={fullScreen.has(candidate.path)}>
        {content}
      </AppShell>
    )
  }

  return (
    <Routes>
      {pages.map((candidate) => (
        <Route key={candidate.path} path={candidate.path} element={element(candidate)} />
      ))}
      <Route
        path="*"
        element={
          <AppShell title={title}>
            <PlaceholderPage title="صفحه پیدا نشد" variant="notFound" />
          </AppShell>
        }
      />
    </Routes>
  )
}
