import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { ISODate } from './contract'

interface AgendaOptions {
  from?: ISODate
  to?: ISODate
  studyId?: string
  enabled?: boolean
}

export function useAgenda({ from, to, studyId, enabled = true }: AgendaOptions = {}) {
  return useQuery({
    queryKey: ['agenda', { from, to, studyId }],
    queryFn: ({ signal }) => api.get('/api/agenda', { query: { from, to, study_id: studyId }, signal }),
    enabled,
  })
}
