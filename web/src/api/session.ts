import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { Session } from './contract'

const SESSION_KEY = ['session'] as const

/** Canvia l'usuari o les dades senceres: tot el que hi havia a la memòria cau deixa de valer. */
function replaceSession(client: QueryClient, session: Session) {
  client.setQueryData(SESSION_KEY, session)
  void client.resetQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] })
}

export function useSessionQuery() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: ({ signal }) => api.get('/api/session', { signal }) })
}

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => api.post('/api/auth/login', { body: { user_id: userId } }),
    onSuccess: (session) => replaceSession(client, session),
  })
}

/** Només a la demo. */
export function useResetDemo() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/demo/reset'),
    onSuccess: (session) => replaceSession(client, session),
  })
}

/** Només a la demo: E01 i E05. */
export function useRunScenario() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: 'E01' | 'E05') => api.post('/api/demo/scenarios/:id', { params: { id } }),
    onSuccess: () => client.invalidateQueries(),
  })
}
