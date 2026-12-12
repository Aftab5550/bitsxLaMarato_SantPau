import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'

export function useParticipants({ studyId, enabled = true }: { studyId?: string; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['participants', { studyId }],
    queryFn: ({ signal }) => api.get('/api/participants', { query: { study_id: studyId }, signal }),
    enabled,
  })
}

export function useReviewParticipant() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.post('/api/participants/:id/review', { params: { id } }),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['participants'] }),
        client.invalidateQueries({ queryKey: ['audit'] }),
      ]),
  })
}

export function useParticipant(id: string) {
  return useQuery({
    queryKey: ['participants', id],
    queryFn: ({ signal }) => api.get('/api/participants/:id', { params: { id }, signal }),
  })
}
