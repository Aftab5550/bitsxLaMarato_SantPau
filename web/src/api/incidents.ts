import { useQuery } from '@tanstack/react-query'
import { api } from './client'

export function useIncidents({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['incidents'],
    queryFn: ({ signal }) => api.get('/api/incidents', { signal }),
    enabled,
  })
}
