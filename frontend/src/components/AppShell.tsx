import { Boxes, LogOut, Menu, Plus, UserRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth, useUser } from '../auth-context'
import { addProductPage, desktopSecondaryNavigation, primaryNavigation } from '../navigation'
import { staffNotice } from '../staff-access'
import { MobileDrawer } from './MobileDrawer'
import { NavigationLinks } from './NavigationLinks'
import { ThemeToggle } from './ThemeToggle'
import { OfflineBanner } from './OfflineBanner'

interface AppShellProps {
  title: string
  children: ReactNode
  immersive?: boolean
}

export function AppShell({ title, children, immersive = false }: AppShellProps) {
  const location = useLocation()
  const incompleteMobile = location.pathname === '/incomplete-products'
  const productsMobile = location.pathname === '/products'
  const { can, logout, writeBlocked, staffAccess } = useAuth()
  const user = useUser()
  const [drawerRoute, setDrawerRoute] = useState<string | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeDrawer = useCallback(() => setDrawerRoute(null), [])

  if (drawerRoute !== null && drawerRoute !== location.key) {
    setDrawerRoute(null)
  }
  const drawerOpen = drawerRoute === location.key
  useEffect(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true })
  }, [location.pathname])

  // Links to pages the role cannot use are not rendered at all (D132).
  const primary = primaryNavigation.filter((item) => can(item.permission))
  const management = desktopSecondaryNavigation.filter((item) => can(item.permission))
  const canAddProduct = can(addProductPage.permission)

  return (
    <>
      <div inert={drawerOpen} aria-hidden={drawerOpen ? true : undefined}>
        <a
          href="#main-content"
          className="focus-ring fixed start-4 top-4 z-50 -translate-y-24 rounded-xl bg-accent px-4 py-3 font-bold text-on-accent focus:translate-y-0"
        >
          پرش به محتوای اصلی
        </a>
        <aside
          data-testid="desktop-sidebar"
          className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col border-e border-text-dark/10 bg-charcoal text-text-dark lg:flex"
        >
          <Link
            to="/"
            className="focus-ring-on-dark mx-4 mb-6 mt-6 flex min-h-14 items-center gap-3 rounded-xl px-3"
            aria-label="آذین شاپ، داشبورد"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent">
              <Boxes size={24} aria-hidden="true" />
            </span>
            <span className="text-base font-bold">آذین شاپ</span>
          </Link>
          <nav aria-label="ناوبری اصلی" className="space-y-2 px-4">
            <NavigationLinks items={primary} />
          </nav>
          {management.length > 0 ? (
            <nav
              aria-label="مدیریت سیستم"
              className="mx-4 mt-7 space-y-2 border-t border-text-dark/15 pt-5"
            >
              <NavigationLinks items={management} />
            </nav>
          ) : null}
          <div className="mx-4 mt-auto border-t border-text-dark/15 py-4">
            <button
              type="button"
              onClick={() => void logout()}
              className="focus-ring-on-dark flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium hover:bg-text-dark/10"
            >
              <LogOut size={21} aria-hidden="true" />
              خروج
            </button>
          </div>
        </aside>
        <div className={`min-h-dvh lg:ms-64 ${incompleteMobile ? 'incomplete-mobile' : ''}`}>
          <header
            className={`${immersive ? 'hidden lg:block' : ''} sticky top-0 z-20 border-b border-slate-200 bg-surface-light pt-[env(safe-area-inset-top)] dark:border-text-dark/15 dark:bg-charcoal lg:bg-cream lg:dark:bg-charcoal`}
          >
            <OfflineBanner />
            <div
              className={`${productsMobile ? 'products-reference-appbar min-h-16 lg:min-h-[50px]' : 'min-h-[50px]'} grid grid-cols-[1fr_minmax(0,1fr)_1fr] items-center gap-1 px-3 sm:px-4 lg:px-6`}
            >
              <div className="flex items-center">
                <button
                  ref={triggerRef}
                  type="button"
                  aria-label="باز کردن منوی کاربری"
                  aria-expanded={drawerOpen}
                  aria-controls={drawerOpen ? 'mobile-drawer' : undefined}
                  onClick={() => setDrawerRoute(location.key)}
                  className="appbar-control group lg:hidden"
                >
                  <span className={`appbar-face ${productsMobile ? '' : '-translate-x-[3px]'}`}>
                    <Menu size={18} aria-hidden="true" />
                  </span>
                </button>
                <Link
                  to="/profile"
                  aria-label={`پروفایل کاربر، ${user.display_name}`}
                  className={`appbar-control group lg:w-auto ${productsMobile ? 'hidden lg:inline-flex' : ''}`}
                >
                  <span className="appbar-face translate-x-[3px] gap-2 lg:w-auto lg:translate-x-0 lg:px-2">
                    <UserRound size={18} aria-hidden="true" />
                    <span className="hidden max-w-40 truncate text-sm font-medium lg:inline">
                      {user.display_name}
                    </span>
                  </span>
                </Link>
              </div>
              <span
                className={`min-w-0 truncate text-center font-bold leading-5 ${productsMobile ? 'text-base' : 'text-xs min-[360px]:text-[13px]'} lg:text-sm`}
              >
                {title}
              </span>
              <div className="flex items-center justify-end">
                {canAddProduct ? (
                  <Link
                    to={addProductPage.path}
                    aria-disabled={writeBlocked}
                    onClick={(event) => {
                      if (writeBlocked) event.preventDefault()
                    }}
                    className="add-product me-3 hidden aria-disabled:opacity-50 lg:inline-flex"
                  >
                    <Plus size={20} aria-hidden="true" />
                    افزودن محصول
                  </Link>
                ) : null}
                <ThemeToggle compact />
              </div>
            </div>
          </header>
          <div
            role={immersive ? undefined : 'main'}
            id="main-content"
            tabIndex={-1}
            className={
              immersive
                ? 'focus:outline-none'
                : `mx-auto max-w-7xl pb-[calc(10rem+var(--app-safe-bottom))] focus:outline-none sm:px-6 lg:px-8 lg:pb-10 lg:pt-8 ${productsMobile ? 'products-page-main px-5 pt-5' : 'px-4 pt-4'}`
            }
          >
            {!immersive &&
            !productsMobile &&
            user.role === 'staff' &&
            (location.pathname === '/' || location.pathname.startsWith('/products')) ? (
              <p
                role="status"
                className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs leading-5 text-slate-600 dark:bg-text-dark/10 dark:text-text-dark"
              >
                {staffNotice(staffAccess)}
              </p>
            ) : null}
            {children}
          </div>
        </div>
        {canAddProduct && !immersive ? (
          <Link
            to={addProductPage.path}
            aria-disabled={writeBlocked}
            onClick={(event) => {
              if (writeBlocked) event.preventDefault()
            }}
            aria-label="افزودن محصول"
            className={`add-product fixed bottom-[calc(5.5rem+var(--app-safe-bottom))] right-[calc(1rem+var(--app-safe-right))] z-30 min-h-11 gap-1.5 ${productsMobile ? 'rounded-full' : 'rounded-2xl'} px-3 text-xs shadow-lg sm:right-[calc(1.5rem+var(--app-safe-right))] lg:hidden`}
          >
            <Plus size={20} aria-hidden="true" />
            افزودن محصول
          </Link>
        ) : null}
        {!immersive ? (
          <nav
            aria-label="ناوبری پایین"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-surface-light px-1 pb-[var(--app-safe-bottom)] pt-1 dark:border-text-dark/15 dark:bg-charcoal lg:hidden"
          >
            {/* Equal columns for however many links the role has: four for Admin, two for Staff. */}
            <div className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
              <NavigationLinks items={primary} variant="bottom" />
            </div>
          </nav>
        ) : null}
      </div>
      {drawerOpen ? <MobileDrawer onClose={closeDrawer} triggerRef={triggerRef} /> : null}
    </>
  )
}
