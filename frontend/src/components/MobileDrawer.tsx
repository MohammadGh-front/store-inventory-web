import { LogOut, X } from 'lucide-react'
import { useEffect, useRef, type RefObject } from 'react'
import { secondaryNavigation } from '../navigation'
import { NavigationLinks } from './NavigationLinks'

interface MobileDrawerProps {
  onClose: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
}

export function MobileDrawer({ onClose, triggerRef }: MobileDrawerProps) {
  const panelRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const trigger = triggerRef.current
    const wasLocked = document.body.classList.contains('overflow-hidden')
    document.body.classList.add('overflow-hidden')
    closeRef.current?.focus()

    function focusableElements() {
      return Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex="0"]',
        ) ?? [],
      )
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
      if (event.key !== 'Tab') return

      const elements = focusableElements()
      const first = elements[0]
      const last = elements.at(-1)
      if (!first || !last) {
        event.preventDefault()
        panelRef.current?.focus()
        return
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    function containFocus(event: FocusEvent) {
      if (event.target instanceof Node && !panelRef.current?.contains(event.target)) {
        closeRef.current?.focus()
      }
    }

    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    let returnFocusToMain = desktopQuery.matches
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) {
        returnFocusToMain = true
        onClose()
      }
    }
    if (returnFocusToMain) onClose()
    desktopQuery.addEventListener('change', closeOnDesktop)
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('focusin', containFocus)

    return () => {
      desktopQuery.removeEventListener('change', closeOnDesktop)
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('focusin', containFocus)
      if (!wasLocked) document.body.classList.remove('overflow-hidden')
      if (returnFocusToMain) document.getElementById('main-content')?.focus()
      else trigger?.focus()
    }
  }, [onClose, triggerRef])

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        tabIndex={-1}
        aria-label="بستن منو"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-charcoal-deep/70"
      />
      <section
        ref={panelRef}
        id="mobile-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
        className="absolute inset-y-0 start-0 flex w-[min(20rem,calc(100%-3rem))] animate-drawer-in flex-col overflow-y-auto bg-charcoal pb-[env(safe-area-inset-bottom)] text-text-dark shadow-xl motion-reduce:animate-none"
      >
        <div className="flex min-h-20 items-center justify-between gap-3 border-b border-text-dark/15 px-5 pt-[env(safe-area-inset-top)]">
          <h2 id="drawer-title" className="text-lg font-bold">
            منوی کاربری
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="بستن منوی کاربری"
            onClick={onClose}
            className="focus-ring-on-dark flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-text-dark/10"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="منوی کاربری" className="space-y-2 p-4">
          <NavigationLinks items={secondaryNavigation} onNavigate={onClose} />
        </nav>
        <div className="mt-auto border-t border-text-dark/15 p-4">
          <button
            type="button"
            disabled
            aria-label="خروج"
            aria-describedby="logout-unavailable"
            className="flex min-h-12 w-full cursor-not-allowed items-center gap-3 rounded-xl border border-dashed border-slate-500 px-4 py-3 text-sm text-slate-400"
          >
            <LogOut size={21} aria-hidden="true" />
            <span>خروج</span>
            <span id="logout-unavailable" className="ms-auto text-xs">
              به‌زودی
            </span>
          </button>
        </div>
      </section>
    </div>
  )
}
