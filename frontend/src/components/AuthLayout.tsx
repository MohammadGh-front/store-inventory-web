import { Boxes } from 'lucide-react'
import type { ReactNode } from 'react'
import { ThemeToggle } from './ThemeToggle'
import { OfflineBanner } from './OfflineBanner'

interface AuthLayoutProps {
  title: string
  children: ReactNode
}

/** Centered card for the screens shown without the app shell: login and forced password change. */
export function AuthLayout({ title, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col px-4 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <OfflineBanner />
      <div className="flex min-h-16 items-center justify-end">
        <ThemeToggle />
      </div>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-16">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent">
            <Boxes size={24} aria-hidden="true" />
          </span>
          <span className="text-base font-bold">موجودی فروشگاه</span>
        </div>
        <h1 className="text-2xl font-bold leading-tight">{title}</h1>
        {children}
      </main>
    </div>
  )
}
