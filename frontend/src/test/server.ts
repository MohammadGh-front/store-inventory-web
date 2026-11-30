import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { api } from '../api'
import type { User } from '../auth-context'

export interface Reply {
  status: number
  data?: unknown
}
type Route = Reply | ((config: InternalAxiosRequestConfig) => Reply)

export const admin: User = {
  username: 'mohammad',
  display_name: 'محمد',
  role: 'admin',
  must_change_password: false,
  permissions: [
    'backup:manage',
    'catalog:read',
    'history:read',
    'product:delete',
    'product:export',
    'product:incomplete',
    'product:read',
    'product:write',
    'settings:manage',
  ],
  hidden_fields: [],
}

export const staff: User = {
  username: 'ali',
  display_name: 'علی رضایی',
  role: 'staff',
  must_change_password: false,
  permissions: [
    'catalog:read',
    'history:read',
    'product:delete',
    'product:export',
    'product:read',
    'product:write',
  ],
  hidden_fields: ['code', 'supplier'],
}

export const notAuthenticated: Reply = {
  status: 401,
  data: { detail: { code: 'not_authenticated' } },
}
export const signedOutRoutes = {
  'GET /auth/me': notAuthenticated,
  'POST /auth/refresh': notAuthenticated,
}

/**
 * Replace the network with a table of `METHOD /path` replies. Requests still pass
 * through the real client, so its headers and interceptors are exercised.
 * Returns the list of calls made, in order.
 */
export function serve(routes: Record<string, Route>): string[] {
  const calls: string[] = []
  api.defaults.adapter = async (config) => {
    const key = `${config.method?.toUpperCase()} ${config.url}`
    calls.push(key)
    const route = routes[key]
    if (!route) throw new AxiosError(`No fake route for ${key}`, 'ERR_NETWORK', config)
    const reply = typeof route === 'function' ? route(config) : route
    const response = {
      data: reply.data,
      status: reply.status,
      statusText: '',
      headers: {},
      config,
    }
    if (reply.status >= 400) {
      throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, response)
    }
    return response
  }
  return calls
}
