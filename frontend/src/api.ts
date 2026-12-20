import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

// Every request carries the custom header the API requires on state changes (D124).
export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
})

export interface ApiErrorDetail {
  code: string
  message?: string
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
// session and repeat the request. Only confirmed rejection ends the session.
api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as
    (InternalAxiosRequestConfig & { retried?: boolean; concealedRetried?: boolean }) | undefined
  // Concealed endpoints return 404 even for an expired access token. Probe the
  // ordinary session endpoint (which renews normally), then retry only a Developer.
  if (
    config &&
    !config.concealedRetried &&
    error.response?.status === 404 &&
    errorDetail(error).code === 'not_found' &&
    /^\/(developer|backups)(\/|$)/.test(config.url ?? '')
  ) {
    config.concealedRetried = true
    const { data } = await api.get<{ role: string }>('/auth/me')
    if (data.role === 'developer') return api(config)
    throw error
  }
  if (
    config?.retried &&
    error.response?.status === 401 &&
    errorDetail(error).code === 'not_authenticated'
  ) {
    sessionLostHandler()
    throw error
  }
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
  refreshing ??= api
    .post('/auth/refresh')
    .catch((refreshError: unknown) => {
      // Offline phones and temporary server failures must not erase a valid session.
      if (
        axios.isAxiosError(refreshError) &&
        refreshError.response?.status === 401 &&
        errorDetail(refreshError).code === 'not_authenticated'
      )
        sessionLostHandler()
      throw refreshError
    })
    .finally(() => {
      refreshing = null
    })
  await refreshing
  return api(config)
})
