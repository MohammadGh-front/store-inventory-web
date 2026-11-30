import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setSessionLostHandler } from './api'
import { AuthContext, type AuthState, type AuthValue, type User } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<AuthState>({ status: 'loading' })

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
        if (!cancelled) setState({ status: 'authenticated', user: data })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'anonymous', signedOut: false })
      })
    return () => {
      cancelled = true
      setSessionLostHandler(() => {})
    }
  }, [forget])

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
      login,
      logout,
      changePassword,
      can: (permission) =>
        state.status === 'authenticated' &&
        (permission === undefined || state.user.permissions.includes(permission)),
      sees: (field) =>
        state.status === 'authenticated' && !state.user.hidden_fields.includes(field),
    }),
    [state, login, logout, changePassword],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
