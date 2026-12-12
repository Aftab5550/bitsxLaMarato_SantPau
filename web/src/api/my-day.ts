import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { MyDay, VisitForm } from './contract'

const KEY = ['my-day']

export function useMyDay() {
  return useQuery({ queryKey: KEY, queryFn: ({ signal }) => api.get('/api/my-day', { signal }) })
}

/** El que desa la web. `missing`, l'estat i l'hora els decideix l'API. */
export type FormContent = Pick<VisitForm, 'values' | 'adverse_events' | 'medication'>

const patchForm = (client: QueryClient, id: string, change: Partial<VisitForm>) =>
  client.setQueryData<MyDay>(KEY, (day) => (day?.form?.id === id ? { ...day, form: { ...day.form, ...change } } : day))

export function useSaveForm(id: string) {
  const client = useQueryClient()
  return useMutation({
    // Un desat darrere l'altre: si arribessin desordenats, guanyaria el text vell.
    scope: { id: `visit-form-${id}` },
    mutationFn: (body: FormContent) => api.put('/api/visit-forms/:id', { params: { id }, body }),
    onMutate: (body) => patchForm(client, id, body),
    onSuccess: ({ missing, saved_at }) => patchForm(client, id, { missing, saved_at }),
  })
}

export function useAddAdverseEvent(id: string) {
  const client = useQueryClient()
  return useMutation({
    scope: { id: `visit-form-${id}` },
    mutationFn: (text: string) => api.post('/api/visit-forms/:id/adverse-events', { params: { id }, body: { text } }),
    onSuccess: ({ missing, saved_at }) => patchForm(client, id, { missing, saved_at }),
  })
}

export function useValidateForm(id: string) {
  const client = useQueryClient()
  return useMutation({
    scope: { id: `visit-form-${id}` },
    mutationFn: () => api.post('/api/visit-forms/:id/validate', { params: { id } }),
    // Canvia la cita a tot arreu, el registre clínic i el registre de canvis.
    onSettled: () => client.invalidateQueries(),
  })
}
