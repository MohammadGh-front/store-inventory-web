import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, errorDetail, setSessionLostHandler } from './api'
import {
  AuthContext,
  type AuthState,
  type AuthValue,
  type User,
  type StaffAccess,
} from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const retrySession = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  // Cached data belongs to the account that loaded it. Drop it whenever the account
  // changes, so the next person on this browser never sees, for example, an Admin's
  // Code and Supplier values.
  const forget = useCallback(() => queryClient.clear(), [queryClient])

  useEffect(() => {
    let cancelled = false
    setSessionLostHandler(() => {
      forget()
      setState({ status: 'anonymous', signedOut: false })
    })
    api
      .get<User>('/auth/me')
      .then(({ data }) => {
        if (!cancelled) {
          forget()
          setState({ status: 'authenticated', user: data })
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (errorDetail(error).code === 'not_authenticated') {
          forget()
          setState({ status: 'anonymous', signedOut: false })
        } else setState({ status: 'unavailable' })
      })
    return () => {
      cancelled = true
      setSessionLostHandler(() => {})
    }
  }, [forget, attempt])

  const login = useCallback(
    async (username: string, password: string) => {
      const { data } = await api.post<User>('/auth/login', { username, password })
      forget()
      setState({ status: 'authenticated', user: data })
    },
    [forget],
  )

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      // Leave the signed-in screens even if the server could not be reached.
      forget()
      setState({ status: 'anonymous', signedOut: true })
    }
  }, [forget])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await api.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    })
    setState((current) =>
      current.status === 'authenticated'
        ? { status: 'authenticated', user: { ...current.user, must_change_password: false } }
        : current,
    )
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      state,
      retrySession,
      login,
      logout,
      changePassword,
      can: (permission) =>
        state.status === 'authenticated' &&
        (!['developer:manage', 'backup:manage'].includes(permission ?? '') ||
          state.user.role === 'developer') &&
        (permission !== 'account:manage' ||
          ['super_admin', 'developer'].includes(state.user.role)) &&
        (permission === undefined || state.user.permissions.includes(permission)),
      sees: (field) =>
        state.status === 'authenticated' && !state.user.hidden_fields.includes(field),
    }),
    [state, retrySession, login, logout, changePassword],
  )

  return state.status === 'authenticated' && state.user.role === 'staff' ? (
    <StaffPolicy value={value} username={state.user.username}>
      {children}
    </StaffPolicy>
  ) : (
    <AuthContext value={value}>{children}</AuthContext>
  )
}

/** Mount only for Staff: no policy cache survives logout or exists for Guests. */
function StaffPolicy({
  value,
  username,
  children,
}: {
  value: AuthValue
  username: string
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const access = useQuery({
    queryKey: ['staff-access', username],
    queryFn: async () => (await api.get<StaffAccess>('/products/access')).data,
    refetchInterval: 15000,
    refetchOnWindowFocus: 'always',
  })
  const policyKey = access.data?.hidden_fields.join(',')
  const previousPolicy = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (
      policyKey !== undefined &&
      previousPolicy.current !== undefined &&
      policyKey !== previousPolicy.current
    ) {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    }
    previousPolicy.current = policyKey
  }, [policyKey, queryClient])
  const hidden = access.isError ? undefined : access.data?.hidden_fields
  return (
    <AuthContext
      value={{
        ...value,
        state: access.isPending ? { status: 'loading' } : value.state,
        staffAccess: access.data,
        writeBlocked:
          !access.data || access.isError || access.data.locked || access.data.remaining === 0,
        sees: (field) =>
          !['code', 'supplier', 'dollar_price'].includes(field) &&
          !(hidden ?? ['purchase_price', 'purchase_price_date']).includes(field),
      }}
    >
      {children}
    </AuthContext>
  )
}
