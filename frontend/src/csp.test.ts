import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// The Jalali date picker adds its stylesheet to the page with a <style> tag when it is
// imported. Production serves `style-src 'self'`, which blocks <style> tags unless their
// exact content is allowed by hash. This test fails when the library's stylesheet and
// the hash in nginx drift apart, which would leave the calendar unstyled in production.
it('nginx allows the date picker stylesheet by hash', async () => {
  await import('./components/DateField')
  const injected = [...document.head.querySelectorAll('style')].map(
    (style) =>
      `'sha256-${createHash('sha256')
        .update(style.textContent ?? '')
        .digest('base64')}'`,
  )
  expect(injected.length).toBeGreaterThan(0)

  const policies = ['nginx/default.conf', 'nginx/https.conf', 'nginx/developer.conf']
    .flatMap((file) => readFileSync(file, 'utf8').split('\n'))
    .filter((line) => line.includes('Content-Security-Policy'))
  expect(policies.length).toBeGreaterThan(0)
  for (const policy of policies) {
    for (const hash of injected) {
      expect(policy, `Add ${hash} to style-src in nginx/default.conf`).toContain(hash)
    }
    expect(policy).not.toContain('unsafe-inline')
  }
}, 20_000) // importing the picker can take seconds on a busy machine
