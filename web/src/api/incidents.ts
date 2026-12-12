import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { ActionRequest, DecisionRequest, Incident, RejectRequest } from './contract'

export function useIncidents({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['incidents'],
    queryFn: ({ signal }) => api.get('/api/incidents', { signal }),
    enabled,
  })
}

export function useIncident(id: string) {
  return useQuery({
    queryKey: ['incidents', id],
    queryFn: ({ signal }) => api.get('/api/incidents/:id', { params: { id }, signal }),
    // Mentre el motor calcula, es torna a preguntar cada segon.
    refetchInterval: (query) => (query.state.data?.status === 'calculating' ? 1000 : false),
  })
}

/**
 * Una decisió toca agenda, participants, capacitat, comptador i registre: es torna a demanar tot.
 * També si falla: un 409 vol dir que el que hi ha a la pantalla ja no és vàlid.
 */
function useIncidentMutation<V>(mutationFn: (variables: V) => Promise<Incident>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (incident) => client.setQueryData(['incidents', incident.id], incident),
    onSettled: () => client.invalidateQueries(),
  })
}

export const useApprove = (id: string) =>
  useIncidentMutation((body: DecisionRequest) => api.post('/api/incidents/:id/approve', { params: { id }, body }))

export const useReject = (id: string) =>
  useIncidentMutation((body: RejectRequest) => api.post('/api/incidents/:id/reject', { params: { id }, body }))

export const useConfirmCancellation = (id: string) =>
  useIncidentMutation((body: RejectRequest) =>
    api.post('/api/incidents/:id/confirm-cancellation', { params: { id }, body }),
  )

export const useRecalculate = (id: string) =>
  useIncidentMutation(() => api.post('/api/incidents/:id/recalculate', { params: { id } }))

export const useTakeAction = (id: string) =>
  useIncidentMutation((body: ActionRequest) => api.post('/api/incidents/:id/actions', { params: { id }, body }))

export function useRemind(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/incidents/:id/remind', { params: { id } }),
    onSettled: () => client.invalidateQueries(),
  })
}
