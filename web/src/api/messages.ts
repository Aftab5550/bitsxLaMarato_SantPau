import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'

const MESSAGES = 'messages'

/** Qui té anotacions sense revisar o consultes sense resposta. */
export function usePendingMessages({ enabled = true } = {}) {
  return useQuery({
    queryKey: [MESSAGES, 'pending'],
    queryFn: ({ signal }) => api.get('/api/messages/pending', { signal }),
    enabled,
  })
}

export function useParticipantMessages(id: string) {
  return useQuery({
    queryKey: [MESSAGES, id],
    queryFn: ({ signal }) => api.get('/api/participants/:id/messages', { params: { id }, signal }),
  })
}

/** També si falla: un 409 vol dir que un company ja l'ha contestat. */
function useMessageMutation<V>(mutationFn: (variables: V) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: [MESSAGES] }),
        client.invalidateQueries({ queryKey: ['audit'] }),
      ]),
  })
}

export const useReviewMessage = (id: string) =>
  useMessageMutation((message_id: string) =>
    api.post('/api/participants/:id/messages/:message_id/review', { params: { id, message_id } }),
  )

export const useReplyMessage = (id: string) =>
  useMessageMutation(({ message_id, text }: { message_id: string; text: string }) =>
    api.post('/api/participants/:id/messages/:message_id/reply', { params: { id, message_id }, body: { text } }),
  )
