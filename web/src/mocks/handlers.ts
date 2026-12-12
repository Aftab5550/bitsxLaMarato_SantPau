import { delay, http, HttpResponse, type HttpResponseResolver } from 'msw'
import type { ActionRequest, BlockRequest, DecisionRequest, Endpoints, MoveRequest, CreateAppointmentRequest, RejectRequest, VisitForm } from '@/api/contract'
import { MockApiError, type MockApi } from './state'

interface Call {
  params: Record<string, string>
  query: Record<string, string | undefined>
  /** Cos JSON sense comprovar: cada ruta en fixa el tipus. */
  body: unknown
}

type Routes = { [K in keyof Endpoints]: (call: Call) => Endpoints[K]['res'] }

/** Una entrada per endpoint: si el contracte en guanya un, TypeScript avisa aquí. */
const createRoutes = (mock: MockApi): Routes => ({
  'POST /api/auth/login': ({ body }) => mock.login((body as { user_id: string }).user_id),
  'GET /api/session': () => mock.session(),

  'GET /api/incidents': () => mock.incidents(),
  'GET /api/incidents/:id': ({ params }) => mock.incident(params.id!),
  'POST /api/incidents/:id/approve': ({ params, body }) => mock.approve(params.id!, body as DecisionRequest),
  'POST /api/incidents/:id/reject': ({ params, body }) => mock.reject(params.id!, body as RejectRequest),
  'POST /api/incidents/:id/recalculate': ({ params }) => mock.recalculate(params.id!),
  'POST /api/incidents/:id/remind': ({ params }) => mock.remind(params.id!),
  'POST /api/incidents/:id/actions': ({ params, body }) => mock.takeAction(params.id!, body as ActionRequest),

  'GET /api/agenda?from&to&study_id': ({ query }) => mock.agenda(query),
  'POST /api/appointments/check-move': ({ body }) => mock.checkMove(body as MoveRequest),
  'POST /api/appointments/move': ({ body }) => mock.move(body as MoveRequest & { reason: string }),
  'POST /api/appointments/create': ({ body }) => mock.create(body as CreateAppointmentRequest),
  'POST /api/appointments/cancel': ({ body }) => mock.cancel(body as { appointment_id: string; reason: string }),

  'GET /api/participants?study_id&phase': ({ query }) => mock.participants(query),
  'GET /api/participants/:id': ({ params }) => mock.participant(params.id!),
  'POST /api/participants/:id/review': ({ params }) => mock.reviewParticipant(params.id!),

  'GET /api/capacity?from&weeks': ({ query }) =>
    mock.capacity({ from: query.from, weeks: query.weeks ? Number(query.weeks) : undefined }),
  'GET /api/availability/sections': () => mock.availabilitySections(),
  'POST /api/availability/blocks/preview': ({ body }) => mock.previewBlock(body as BlockRequest),
  'POST /api/availability/blocks': ({ body }) => mock.createBlock(body as BlockRequest),

  'GET /api/my-day?date': ({ query }) => mock.myDay(query.date),
  'PUT /api/visit-forms/:id': ({ params, body }) => mock.saveForm(params.id!, body as Partial<VisitForm>),
  'POST /api/visit-forms/:id/adverse-events': ({ params, body }) =>
    mock.addAdverseEvent(params.id!, (body as { text: string }).text),
  'POST /api/visit-forms/:id/validate': ({ params }) => mock.validateForm(params.id!),

  'GET /api/studies': () => mock.studies(),
  'GET /api/studies/:id': ({ params }) => mock.study(params.id!),
  'POST /api/studies/import': ({ body }) => mock.importStudy(body),
  'GET /api/studies/:id/import': ({ params }) => mock.studyImport(params.id!),
  'POST /api/studies/import/:import_id/draft': ({ params }) => mock.saveStudyDraft(params.import_id!),
  'POST /api/studies/import/:import_id/activate': ({ params, body }) =>
    mock.activateStudy(params.import_id!, body as { start: string }),

  'GET /api/audit?from&study_id&participant_id&actor': ({ query }) => mock.audit(query),

  'POST /api/demo/scenarios/:id': ({ params }) => mock.runScenario(params.id!),
  'POST /api/demo/reset': () => mock.reset(),
})

/** Entre 300 i 600 ms, perquè es vegin els estats de càrrega. */
const randomLatency = () => 300 + Math.random() * 300

export function createHandlers(mock: MockApi, latency: () => number = randomLatency) {
  return Object.entries(createRoutes(mock)).map(([key, route]) => {
    const [method, target] = key.split(' ') as ['GET' | 'POST' | 'PUT', string]
    const path = `*${target.split('?')[0]}`

    const resolver: HttpResponseResolver = async ({ request, params }) => {
      const text = await request.text()
      const wait = latency()
      if (wait > 0) await delay(wait)
      try {
        return HttpResponse.json(
          route({
            params: params as Record<string, string>,
            query: Object.fromEntries(new URL(request.url).searchParams),
            body: text ? JSON.parse(text) : {},
          }),
        )
      } catch (error) {
        if (error instanceof MockApiError) return HttpResponse.json(error.body, { status: error.status })
        if (error instanceof SyntaxError) {
          return HttpResponse.json({ code: 'invalid', message: 'El cos no és JSON vàlid.' }, { status: 422 })
        }
        throw error
      }
    }

    if (method === 'GET') return http.get(path, resolver)
    if (method === 'PUT') return http.put(path, resolver)
    return http.post(path, resolver)
  })
}
