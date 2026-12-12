import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { api } from './client'
import type { ActivityId, Study } from './contract'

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
