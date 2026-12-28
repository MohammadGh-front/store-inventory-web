import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { updateThemeColor } from '../theme'

export function ThemeToggle({
  bordered = false,
  compact = false,
}: {
  bordered?: boolean
  compact?: boolean
}) {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'))

  function toggleTheme() {
    const nextIsDark = !isDark
    document.documentElement.classList.toggle('dark', nextIsDark)
    updateThemeColor(nextIsDark)
    setIsDark(nextIsDark)
    try {
      window.localStorage.setItem('store-inventory-theme', nextIsDark ? 'dark' : 'light')
    } catch {
      // The theme still works when the browser blocks storage.
    }
  }

  const Icon = isDark ? Sun : Moon

  return (
    <button
      type="button"
      aria-label="حالت تاریک"
      aria-pressed={isDark}
      onClick={toggleTheme}
      className={
        compact
          ? 'appbar-control group'
          : `focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-charcoal/10 dark:hover:bg-text-dark/10 ${bordered ? 'border border-slate-300 dark:border-text-dark/25 lg:border-0' : ''}`
      }
    >
      {compact ? (
        <span className="appbar-face">
          <Icon size={18} aria-hidden="true" />
        </span>
      ) : (
        <Icon size={21} aria-hidden="true" />
      )}
    </button>
  )
}
