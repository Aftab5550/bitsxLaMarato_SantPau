import { useQuery } from '@tanstack/react-query'
import { api } from './client'

export function useParticipants({ studyId, enabled = true }: { studyId?: string; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['participants', { studyId }],
    queryFn: ({ signal }) => api.get('/api/participants', { query: { study_id: studyId }, signal }),
    enabled,
  })
}
