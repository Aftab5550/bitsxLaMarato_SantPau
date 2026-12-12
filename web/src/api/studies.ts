import { useMutation, useQueries, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { api } from './client'
import type { ActivityId, ISODate, Study } from './contract'

export function useStudies({ enabled = true } = {}) {
  return useQuery({ queryKey: ['studies'], queryFn: ({ signal }) => api.get('/api/studies', { signal }), enabled })
}

const studyQuery = (id: string) => ({
  queryKey: ['studies', id],
  queryFn: ({ signal }: { signal: AbortSignal }) => api.get('/api/studies/:id', { params: { id }, signal }),
})

const toNames = (results: UseQueryResult<Study>[]) =>
  new Map(results.flatMap(({ data }) => data?.activities.map((item) => [`${data.id}/${item.id}`, item.short_name]) ?? []))

/** Nom curt de cada prova. Depèn de l'estudi: A05 pot ser una altra cosa en un altre protocol. */
export function useActivityNames({ enabled = true } = {}) {
  const studies = useStudies({ enabled })
  const names = useQueries({ queries: (studies.data ?? []).map((study) => studyQuery(study.id)), combine: toNames })
  return (studyId: string, activityId: ActivityId) => names.get(`${studyId}/${activityId}`) ?? activityId
}

/** Nom visible de cada estudi a partir del seu identificador. */
export function useStudyNames() {
  const names = new Map(useStudies().data?.map((study) => [study.id, study.name]))
  return (studyId: string) => names.get(studyId) ?? studyId
}

export function useStudy(id: string | undefined) {
  return useQuery({ ...studyQuery(id ?? ''), enabled: id !== undefined })
}

/** Revisió pendent d'un estudi que encara no és actiu. */
export function useStudyImport(studyId: string | undefined) {
  return useQuery({
    queryKey: ['study-import', studyId],
    queryFn: ({ signal }) => api.get('/api/studies/:id/import', { params: { id: studyId! }, signal }),
    enabled: studyId !== undefined,
  })
}

/** Puja un estudi i en torna la revisió. No l'activa. */
export function useImportStudy() {
  return useMutation({ mutationFn: (body: unknown) => api.post('/api/studies/import', { body }) })
}

export function useSaveDraft(importId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/studies/import/:import_id/draft', { params: { import_id: importId } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['studies'] }),
  })
}

export function useActivateStudy(importId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (start: ISODate) =>
      api.post('/api/studies/import/:import_id/activate', { params: { import_id: importId }, body: { start } }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['studies'] }),
        client.invalidateQueries({ queryKey: ['audit'] }),
      ]),
  })
}
