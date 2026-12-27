import { NavLink } from 'react-router'
import type { NavigationItem } from '../navigation'

interface NavigationLinksProps {
  items: NavigationItem[]
  onNavigate?: () => void
  variant?: 'vertical' | 'bottom'
}

export function NavigationLinks({ items, onNavigate, variant = 'vertical' }: NavigationLinksProps) {
  return items.map(({ path, title, icon: Icon }) => (
    <NavLink
      key={path}
      to={path}
      // "Products" stays highlighted on a product's own pages; the dashboard matches exactly.
      end={path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        variant === 'bottom'
          ? `focus-ring relative flex min-h-16 min-w-11 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-xs leading-5 ${
              isActive
                ? 'font-bold text-accent-strong dark:text-accent'
                : 'font-medium text-slate-600 hover:bg-slate-100 dark:text-text-dark dark:hover:bg-text-dark/10'
            }`
          : `focus-ring-on-dark relative flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm ${
              isActive
                ? 'bg-text-dark/10 font-bold text-accent'
                : 'font-medium text-text-dark hover:bg-text-dark/10'
            }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              aria-hidden="true"
              className={
                variant === 'bottom'
                  ? 'absolute left-1/2 top-0 h-1 w-6 -translate-x-1/2 rounded-b-full bg-accent'
                  : 'absolute start-0 h-5 w-1 rounded-e-full bg-accent'
              }
            />
          ) : null}
          <Icon size={21} className="shrink-0" aria-hidden="true" />
          <span
            className={
              variant === 'bottom'
                ? 'max-w-full whitespace-nowrap text-center text-[11px] leading-4 sm:text-xs'
                : undefined
            }
          >
            {title}
          </span>
        </>
      )}
    </NavLink>
  ))
}
