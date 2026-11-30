import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setSessionLostHandler } from './api'
import { AuthContext, type AuthState, type AuthValue, type User } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setSessionLostHandler(() => setState({ status: 'anonymous', signedOut: false }))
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
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const { data } = await api.post<User>('/auth/login', { username, password })
    setState({ status: 'authenticated', user: data })
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      // Leave the signed-in screens even if the server could not be reached.
      setState({ status: 'anonymous', signedOut: true })
    }
  }, [])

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
    }),
    [state, login, logout, changePassword],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
