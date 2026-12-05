import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'

/** One refresh on a downward gesture at the top. The visible refresh button remains available. */
export function PullToRefresh({
  children,
  refresh,
  busy,
}: {
  children: ReactNode
  refresh: () => Promise<unknown>
  busy: boolean
}) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const [ready, setReady] = useState(false)
  const armed = useRef(false)
  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.overscrollBehaviorY
    root.style.overscrollBehaviorY = 'contain'
    return () => {
      root.style.overscrollBehaviorY = previous
    }
  }, [])

  function move(event: TouchEvent) {
    const touch = event.touches[0]
    const origin = start.current
    if (!origin || !touch) return
    if (
      event.touches.length !== 1 ||
      Math.abs(touch.clientX - origin.x) > 40 ||
      window.scrollY > 0
    ) {
      start.current = null
      armed.current = false
      setReady(false)
      return
    }
    armed.current = touch.clientY - origin.y >= 80
    setReady(armed.current)
  }

  function reset() {
    start.current = null
    armed.current = false
    setReady(false)
  }

  return (
    <div
      onTouchStart={(event) => {
        const touch = event.touches[0]
        if (
          !busy &&
          navigator.onLine &&
          event.touches.length === 1 &&
          window.scrollY <= 0 &&
          window.matchMedia('(max-width: 1023px)').matches &&
          touch
        ) {
          start.current = { x: touch.clientX, y: touch.clientY }
        }
      }}
      onTouchMove={move}
      onTouchCancel={reset}
      onTouchEnd={() => {
        const shouldRefresh = armed.current && !busy && navigator.onLine
        reset()
        if (shouldRefresh) void refresh().catch(() => {})
      }}
    >
      {ready ? (
        <p role="status" className="py-3 text-center text-sm">
          برای تازه‌سازی رها کنید
        </p>
      ) : null}
      {children}
    </div>
  )
}
