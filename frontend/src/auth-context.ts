import { createContext, useContext } from 'react'

export interface User {
  username: string
  display_name: string
  role: 'developer' | 'super_admin' | 'admin' | 'staff'
  must_change_password: boolean
  /** Action names from the API's policy map, e.g. `settings:manage`. */
  permissions: string[]
  /** Product fields this account never receives and may not send, e.g. `code`. */
  hidden_fields: string[]
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  // `signedOut` is true after an explicit logout, so login does not return to the old page.
  | { status: 'anonymous'; signedOut: boolean }
  | { status: 'authenticated'; user: User }

export interface AuthValue {
  staffAccess?: StaffAccess
  writeBlocked?: boolean
  state: AuthState
  retrySession: () => void
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  /** True when the signed-in user may use a page or action; no permission means everyone. */
  can: (permission?: string) => boolean
  /** True when the signed-in user may see and edit a product field. */
  sees: (field: string) => boolean
}

export interface StaffAccess {
  locked: boolean
  limit: number | null
  used: number
  remaining: number | null
  hidden_fields: string[]
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

/** The signed-in user. Only call this below the route guard in App. */
export function useUser(): User {
  const { state } = useAuth()
  if (state.status !== 'authenticated') throw new Error('No signed-in user')
  return state.user
}

export const roleLabels: Record<User['role'], string> = {
  developer: 'توسعه‌دهنده',
  super_admin: 'مدیر ارشد',
  admin: 'مدیر',
  staff: 'کارمند',
}
