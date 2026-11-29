import { useEffect } from 'react'
import { matchPath, Route, Routes, useLocation } from 'react-router'
import { AppShell } from './components/AppShell'
import { pages } from './navigation'
import { DashboardPage } from './pages/DashboardPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

export default function App() {
  const { pathname } = useLocation()
  const title =
    pages.find((page) => matchPath({ path: page.path, end: true }, pathname))?.title ??
    'صفحه پیدا نشد'

  useEffect(() => {
    document.title = `${title} | موجودی فروشگاه`
  }, [title])

  return (
    <AppShell title={title}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        {pages
          .filter((page) => page.path !== '/')
          .map((page) => (
            <Route
              key={page.path}
              path={page.path}
              element={<PlaceholderPage title={page.title} />}
            />
          ))}
        <Route path="*" element={<PlaceholderPage title="صفحه پیدا نشد" notFound />} />
      </Routes>
    </AppShell>
  )
}
