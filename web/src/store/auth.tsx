import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { DEMO_EMAIL, DEMO_PASSWORD, DEMO_USER_NAME, SESSION_STORAGE_KEY } from '@/domain/seed'

export interface SessionUser {
  name: string
  email: string
}

interface AuthValue {
  user: SessionUser | null
  login: (email: string, password: string) => void
  logout: () => void
}

const DEMO_USER: SessionUser = { name: DEMO_USER_NAME, email: DEMO_EMAIL }
const AuthContext = createContext<AuthValue | null>(null)

function readSession(): SessionUser | null {
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY) === '1' ? DEMO_USER : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(readSession)

  const value = useMemo<AuthValue>(
    () => ({
      user,
      login(email, password) {
        if (email.trim().toLowerCase() !== DEMO_EMAIL || password !== DEMO_PASSWORD) {
          throw new Error('Correo o contraseña incorrectos. Usa las credenciales de la demo.')
        }
        try {
          window.localStorage.setItem(SESSION_STORAGE_KEY, '1')
        } catch {
          // sin almacenamiento: la sesión vive en memoria
        }
        setUser(DEMO_USER)
      },
      logout() {
        try {
          window.localStorage.removeItem(SESSION_STORAGE_KEY)
        } catch {
          // nada
        }
        setUser(null)
      },
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return context
}

export { DEMO_EMAIL, DEMO_PASSWORD }
