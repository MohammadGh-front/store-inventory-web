import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { OfflineBanner } from './components/OfflineBanner'
import { PullToRefresh } from './components/PullToRefresh'
import { setMediaQueryMatches } from './test/setup'

it('announces disconnection and removes the notice after reconnecting', () => {
  const online = vi.spyOn(navigator, 'onLine', 'get')
  online.mockReturnValue(true)
  render(<OfflineBanner />)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  online.mockReturnValue(false)
  fireEvent(window, new Event('offline'))
  expect(screen.getByRole('status')).toHaveTextContent('اتصال اینترنت قطع است')
  online.mockReturnValue(true)
  fireEvent(window, new Event('online'))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('refreshes only after releasing a complete downward mobile gesture at the top', async () => {
  setMediaQueryMatches('(max-width: 1023px)', true)
  const refresh = vi.fn().mockResolvedValue(undefined)
  const { container, unmount } = render(
    <PullToRefresh busy={false} refresh={refresh}>
      <p>نتیجه</p>
    </PullToRefresh>,
  )
  const surface = container.firstElementChild!
  const drag = (x: number, y: number) => {
    fireEvent.touchStart(surface, { touches: [{ clientX: 20, clientY: 20 }] })
    fireEvent.touchMove(surface, { touches: [{ clientX: x, clientY: y }] })
    fireEvent.touchEnd(surface)
  }
  drag(20, 50)
  drag(100, 150)
  expect(refresh).not.toHaveBeenCalled()
  fireEvent.touchStart(surface, { touches: [{ clientX: 20, clientY: 20 }] })
  fireEvent.touchMove(surface, { touches: [{ clientX: 20, clientY: 120 }] })
  expect(screen.getByRole('status')).toHaveTextContent('برای تازه‌سازی رها کنید')
  expect(refresh).not.toHaveBeenCalled()
  fireEvent.touchEnd(surface)
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
  expect(document.documentElement.style.overscrollBehaviorY).toBe('contain')
  unmount()
  expect(document.documentElement.style.overscrollBehaviorY).not.toBe('contain')
})

it('never refreshes offline or during an existing request', () => {
  setMediaQueryMatches('(max-width: 1023px)', true)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const refresh = vi.fn()
  const { container } = render(
    <PullToRefresh busy={true} refresh={refresh}>
      <p>نتیجه</p>
    </PullToRefresh>,
  )
  const surface = container.firstElementChild!
  fireEvent.touchStart(surface, { touches: [{ clientX: 20, clientY: 20 }] })
  fireEvent.touchMove(surface, { touches: [{ clientX: 20, clientY: 120 }] })
  fireEvent.touchEnd(surface)
  expect(refresh).not.toHaveBeenCalled()
})
