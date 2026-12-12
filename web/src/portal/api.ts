import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import { api, ApiRequestError } from '@/api/client'
import type { ISODate } from '@/api/contract'
import type {
  DiaryEntry, Family, NewPortalRequest, PortalPermission, PortalRequest, PortalSession, PortalVisit, Relative,
} from '@/api/portal-contract'
import { text } from './text'

const PORTAL = 'portal'
const SESSION = [PORTAL, 'session']
const visitKey = (date: ISODate) => [PORTAL, 'visit', date]

// ---------- Sessió ----------

export const PortalSessionContext = createContext<PortalSession | null>(null)

export function usePortalSession(): PortalSession {
  const session = useContext(PortalSessionContext)
  if (!session) throw new Error('usePortalSession només funciona dins del marc del portal')
  return session
}

/** Serveix per amagar el que no es pot fer. Qui ho impedeix de debò és l'API. */
export const usePortalCan = (permission: PortalPermission): boolean =>
  usePortalSession().permissions.includes(permission)

export const usePortalSessionQuery = () =>
  useQuery({ queryKey: SESSION, queryFn: ({ signal }) => api.get('/api/portal/session', { signal }) })

export function usePortalLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { code: string; password: string }) => api.post('/api/portal/login', { body }),
    onSuccess: (session) => {
      // El que hi havia a la memòria cau era d'un altre compte.
      client.removeQueries({ queryKey: [PORTAL] })
      client.setQueryData(SESSION, session)
    },
  })
}

export function usePortalLogout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/portal/logout'),
    onSuccess: () => client.removeQueries({ queryKey: [PORTAL] }),
  })
}

// ---------- Visites ----------

export const useVisits = () =>
  useQuery({ queryKey: [PORTAL, 'visits'], queryFn: ({ signal }) => api.get('/api/portal/visits', { signal }) })

export const useVisit = (date: ISODate) =>
  useQuery({
    queryKey: visitKey(date),
    queryFn: ({ signal }) => api.get('/api/portal/visits/:date', { params: { date }, signal }),
  })

/** `true` confirma i `false` ho desfà. La pantalla no canvia fins que l'API respon. */
export function useConfirmVisit(date: ISODate) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (confirmed: boolean) =>
      confirmed
        ? api.post('/api/portal/visits/:date/confirm', { params: { date } })
        : api.delete('/api/portal/visits/:date/confirm', { params: { date } }),
    onSuccess: (visit) => client.setQueryData(visitKey(date), visit),
    onSettled: () => client.invalidateQueries({ queryKey: [PORTAL] }),
  })
}

// ---------- Peticions i avisos ----------

type OpenRequest = PortalRequest & { status: 'sent' | 'in_review' }

/** L'equip encara no l'ha contestada. */
export const isOpenRequest = (request: PortalRequest | null): request is OpenRequest =>
  request?.status === 'sent' || request?.status === 'in_review'

/** En acabar, la visita ja porta la petició: la que s'ha enviat o, si n'hi havia una, la que ja hi era. */
export function useSendRequest(date: ISODate) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: NewPortalRequest) => api.post('/api/portal/requests', { body }),
    onSuccess: (request) =>
      client.setQueryData<PortalVisit>(visitKey(date), (visit) => visit && { ...visit, request, can_request: false }),
    onSettled: () => client.invalidateQueries({ queryKey: [PORTAL] }),
  })
}

export const useNotices = () =>
  useQuery({ queryKey: [PORTAL, 'notices'], queryFn: ({ signal }) => api.get('/api/portal/notices', { signal }) })

export function useReadNotice(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/portal/notices/:id/read', { params: { id } }),
    onSettled: () => client.invalidateQueries({ queryKey: [PORTAL, 'notices'] }),
  })
}

// ---------- Diari i ajuda ----------

export const useDiary = ({ enabled }: { enabled: boolean }) =>
  useQuery({ queryKey: [PORTAL, 'diary'], queryFn: ({ signal }) => api.get('/api/portal/diary', { signal }), enabled })

export function useAddDiaryEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: Pick<DiaryEntry, 'topics' | 'severity' | 'text'>) => api.post('/api/portal/diary', { body }),
    onSettled: () => client.invalidateQueries({ queryKey: [PORTAL, 'diary'] }),
  })
}

export const useQuestions = () =>
  useQuery({ queryKey: [PORTAL, 'questions'], queryFn: ({ signal }) => api.get('/api/portal/questions', { signal }) })

export function useAsk() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { text: string }) => api.post('/api/portal/questions', { body }),
    onSettled: () => client.invalidateQueries({ queryKey: [PORTAL, 'questions'] }),
  })
}

export const useFaq = () =>
  useQuery({ queryKey: [PORTAL, 'faq'], queryFn: ({ signal }) => api.get('/api/portal/faq', { signal }) })

export const useDocuments = () =>
  useQuery({ queryKey: [PORTAL, 'documents'], queryFn: ({ signal }) => api.get('/api/portal/documents', { signal }) })

// ---------- Família ----------

const FAMILY = [PORTAL, 'family']

export const useFamily = () =>
  useQuery({ queryKey: FAMILY, queryFn: ({ signal }) => api.get('/api/portal/relatives', { signal }) })

/** Cada canvi torna la família sencera, amb l'historial al dia. */
function useFamilyMutation<V = void>(mutationFn: (variables: V) => Promise<Family>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (family) => client.setQueryData(FAMILY, family),
    onError: () => client.invalidateQueries({ queryKey: FAMILY }),
  })
}

export const useAddRelative = () =>
  useFamilyMutation((body: Pick<Relative, 'relation' | 'permissions'>) => api.post('/api/portal/relatives', { body }))

export const useSetPermissions = (id: string) =>
  useFamilyMutation((permissions: PortalPermission[]) =>
    api.put('/api/portal/relatives/:id', { params: { id }, body: { permissions } }),
  )

export const useRemoveRelative = (id: string) =>
  useFamilyMutation(() => api.delete('/api/portal/relatives/:id', { params: { id } }))

// ---------- Errors ----------

/** Què li diem. `sending`: s'estava enviant alguna cosa, i cal saber que no ha arribat. */
export function errorText(error: unknown, sending = false): string {
  if (!(error instanceof ApiRequestError)) return text.status.unexpected
  if (error.code === 'network') return sending ? text.status.notSent : text.status.network
  return error.code === 'unexpected' ? text.status.unexpected : error.message
}
