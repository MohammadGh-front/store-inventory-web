import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { themeColors } from './theme'

const script = readFileSync(resolve('public', 'theme-init.js'), 'utf8')

describe('initial theme', () => {
  it.each([
    { saved: null, desktop: false, dark: true },
    { saved: null, desktop: true, dark: false },
    { saved: 'light', desktop: false, dark: false },
    { saved: 'dark', desktop: true, dark: true },
    { saved: 'invalid', desktop: false, dark: true },
    { saved: 'invalid', desktop: true, dark: false },
  ])('uses preference $saved at desktop=$desktop', ({ saved, desktop, dark }) => {
    const matchMedia = vi.fn().mockReturnValue({ matches: desktop })
    runInNewContext(script, {
      document,
      window: { localStorage: { getItem: () => saved }, matchMedia },
    })
    expect(document.documentElement.classList.contains('dark')).toBe(dark)
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      themeColors[dark ? 'dark' : 'light'],
    )
    expect(document.documentElement).not.toHaveAttribute('style')
    if (saved === 'light' || saved === 'dark') expect(matchMedia).not.toHaveBeenCalled()
    else expect(matchMedia).toHaveBeenCalledWith('(min-width: 1024px)')
  })

  it('falls back to the viewport when storage is blocked', () => {
    runInNewContext(script, {
      document,
      window: {
        localStorage: {
          getItem: () => {
            throw new Error('blocked')
          },
        },
        matchMedia: () => ({ matches: false }),
      },
    })
    expect(document.documentElement).toHaveClass('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      themeColors.dark,
    )
  })
})
