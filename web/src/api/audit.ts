import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { ISODate } from './contract'

export interface AuditFilters {
  from?: ISODate
  studyId?: string
  participantId?: string
  actor?: string
}

export function useAudit(filters: AuditFilters = {}, { enabled = true } = {}) {
  const { from, studyId, participantId, actor } = filters
  return useQuery({
    queryKey: ['audit', filters],
    queryFn: ({ signal }) =>
      api.get('/api/audit', { query: { from, study_id: studyId, participant_id: participantId, actor }, signal }),
    enabled,
    // En canviar un filtre es manté la taula anterior fins que arriba la nova.
    placeholderData: keepPreviousData,
  })
}
