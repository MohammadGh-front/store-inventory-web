import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, errorDetail, setSessionLostHandler } from './api'
import { notAuthenticated, serve } from './test/server'

afterEach(() => setSessionLostHandler(() => {}))

it.each([503, 403, null])(
  'keeps the session after transient refresh failure %s and permits retry',
  async (status) => {
    const lost = vi.fn()
    setSessionLostHandler(lost)
    serve({
      'GET /auth/me': notAuthenticated,
      ...(status ? { 'POST /auth/refresh': { status } } : {}),
    })
    await expect(api.get('/auth/me')).rejects.toThrow()
    expect(lost).not.toHaveBeenCalled()
    let renewed = false
    serve({
      'GET /auth/me': () => (renewed ? { status: 200, data: 'restored' } : notAuthenticated),
      'POST /auth/refresh': () => {
        renewed = true
        return { status: 200 }
      },
    })
    expect((await api.get('/auth/me')).data).toBe('restored')
    expect(lost).not.toHaveBeenCalled()
  },
)

describe('کلاینت API', () => {
  it('سرآیند اختصاصی را با هر درخواست می‌فرستد', async () => {
    let header: unknown
    serve({
      'POST /auth/logout': (config) => {
        header = config.headers.get('X-Requested-With')
        return { status: 204 }
      },
    })
    await api.post('/auth/logout')
    expect(header).toBe('XMLHttpRequest')
  })

  it('توکن منقضی را یک بار تمدید و درخواست‌ها را تکرار می‌کند', async () => {
    let renewed = false
    const calls = serve({
      'GET /auth/me': () => (renewed ? { status: 200, data: 'ok' } : notAuthenticated),
      'POST /auth/refresh': () => {
        renewed = true
        return { status: 200 }
      },
    })

    const [first, second] = await Promise.all([api.get('/auth/me'), api.get('/auth/me')])

    expect(first.data).toBe('ok')
    expect(second.data).toBe('ok')
    expect(calls.filter((call) => call === 'POST /auth/refresh')).toHaveLength(1)
  })

  it('با شکست تمدید، پایان نشست را اعلام می‌کند و دوباره تلاش نمی‌کند', async () => {
    const sessionLost = vi.fn()
    setSessionLostHandler(sessionLost)
    const calls = serve({
      'GET /auth/me': notAuthenticated,
      'POST /auth/refresh': notAuthenticated,
    })

    await expect(api.get('/auth/me')).rejects.toThrow()

    expect(sessionLost).toHaveBeenCalledOnce()
    expect(calls).toEqual(['GET /auth/me', 'POST /auth/refresh'])
    setSessionLostHandler(() => {})
  })

  it('خطاهای دیگر را بدون تمدید برمی‌گرداند', async () => {
    const calls = serve({
      'POST /auth/login': { status: 401, data: { detail: { code: 'invalid_credentials' } } },
      'GET /products': { status: 403, data: { detail: { code: 'forbidden' } } },
    })

    const login = await api.post('/auth/login').catch(errorDetail)
    const forbidden = await api.get('/products').catch(errorDetail)
    const offline = await api.get('/missing').catch(errorDetail)

    expect(login).toEqual({ code: 'invalid_credentials' })
    expect(forbidden).toEqual({ code: 'forbidden' })
    expect(offline).toEqual({ code: 'network_error' })
    expect(calls).not.toContain('POST /auth/refresh')
  })
})
