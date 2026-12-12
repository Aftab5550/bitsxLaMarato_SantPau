import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { CreateAppointmentRequest, ISODate, MoveRequest } from './contract'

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

/** Comprovació prèvia d'un moviment. null = encara no hi ha res a comprovar. */
export function useCheckMove(move: MoveRequest | null) {
  return useQuery({
    queryKey: ['check-move', move],
    queryFn: ({ signal }) => api.post('/api/appointments/check-move', { body: move!, signal }),
    enabled: move !== null,
    placeholderData: keepPreviousData,
    // El resultat només val ara: l'agenda pot canviar.
    staleTime: 0,
    gcTime: 0,
  })
}

export function useMoveAppointment() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: MoveRequest & { reason: string }) => api.post('/api/appointments/move', { body }),
    // Toca agenda, participants, capacitat i registre. Si falla amb 409, també cal l'agenda nova.
    onSettled: () => client.invalidateQueries(),
  })
}

export function useCreateAppointment() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateAppointmentRequest) => api.post('/api/appointments/create', { body }),
    onSettled: () => client.invalidateQueries(),
  })
}

export function useCancelAppointment() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { appointment_id: string; reason: string }) => api.post('/api/appointments/cancel', { body }),
    onSettled: () => client.invalidateQueries(),
  })
}
