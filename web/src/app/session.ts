import { createContext, useContext } from 'react'
import type { Session } from '@/api/contract'
import { can, type Action, type Target } from './permissions'

export const SessionContext = createContext<Session | null>(null)

/** Sessió de l'usuari. `session.now` és l'única font d'"avui" a tota la web. */
export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession només funciona dins de Layout')
  return session
}

export function useCan() {
  const { user } = useSession()
  return (action: Action, target?: Target) => can(user, action, target)
}
