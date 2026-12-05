import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { themeColors } from '../theme'

const mediaQueries = new Map<string, MediaQueryList>()

export function setMediaQueryMatches(query: string, matches: boolean) {
  const mediaQuery = window.matchMedia(query)
  Object.defineProperty(mediaQuery, 'matches', { value: matches, configurable: true })
  const event = new Event('change') as MediaQueryListEvent
  Object.defineProperties(event, { matches: { value: matches }, media: { value: query } })
  mediaQuery.dispatchEvent(event)
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string): MediaQueryList => {
    const existing = mediaQueries.get(query)
    if (existing) return existing
    const target = new EventTarget()
    const mediaQuery: MediaQueryList = {
      matches: false,
      media: query,
      onchange: null,
      addListener: (listener) => {
        if (listener) target.addEventListener('change', listener as EventListener)
      },
      removeListener: (listener) => {
        if (listener) target.removeEventListener('change', listener as EventListener)
      },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
    }
    mediaQueries.set(query, mediaQuery)
    return mediaQuery
  }),
})

let themeMeta: HTMLMetaElement
beforeEach(() => {
  themeMeta = document.createElement('meta')
  themeMeta.name = 'theme-color'
  themeMeta.content = themeColors.light
  document.head.append(themeMeta)
})

afterEach(() => {
  cleanup()
  mediaQueries.clear()
  themeMeta.remove()
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.body.classList.remove('overflow-hidden')
  vi.restoreAllMocks()
})
// Load the signed-in route chunk before each worker starts its UI assertions.
// E2E tests exercise the production lazy boundary and network loading separately.
import '../AuthenticatedApp'

// jsdom has no top layer; real native modal behavior is covered in Playwright.
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open')
}
