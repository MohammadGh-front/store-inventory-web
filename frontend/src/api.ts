import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

// Every request carries the custom header the API requires on state changes (D124).
export const api = axios.create({
  baseURL: '/api',
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
})

export interface ApiErrorDetail {
  code: string
  retry_after_minutes?: number
  problems?: string[]
}

export const BACKUP_IN_PROGRESS_MESSAGE =
  'پشتیبان‌گیری در حال انجام است. پس از پایان آن دوباره تلاش کنید.'

/** The API answers errors with `{ detail: { code } }`; the UI maps codes to Persian text. */
export function errorDetail(error: unknown): ApiErrorDetail {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail
    if (detail && typeof detail === 'object' && 'code' in detail) return detail as ApiErrorDetail
    if (!error.response) return { code: 'network_error' }
  }
  return { code: 'unknown_error' }
}

let sessionLostHandler = () => {}
export function setSessionLostHandler(handler: () => void) {
  sessionLostHandler = handler
}

let refreshing: Promise<unknown> | null = null
const AUTH_CALLS = ['/auth/login', '/auth/refresh']

// The 15-minute access token expires silently: renew it once from the refresh
// session and repeat the request. Only a failed renewal ends the session (D133).
api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined
  if (
    !config ||
    config.retried ||
    AUTH_CALLS.includes(config.url ?? '') ||
    errorDetail(error).code !== 'not_authenticated'
  ) {
    throw error
  }
  config.retried = true
  // Requests that fail together share one renewal.
  refreshing ??= api.post('/auth/refresh').finally(() => {
    refreshing = null
  })
  try {
    await refreshing
  } catch {
    sessionLostHandler()
    throw error
  }
  return api(config)
})
