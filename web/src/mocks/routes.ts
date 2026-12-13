/** Rutes de l'API simulada, sense saber qui les serveix: MSW a `npm run dev` i les proves, o el servidor de demo. */
import type {
  NewDevice, NewDiaryEntry, NewPatientDocument, NewPortalRequest, NewQuestion, NewRelative, PortalPermission,
} from '@/api/portal-contract'
import type {
  ActionRequest, BlockRequest, CreateAppointmentRequest, DecisionRequest, Endpoints, MoveRequest, RejectRequest, VisitForm,
} from '@/api/contract'
import { MockApiError, type MockApi } from './state'

export interface ApiCall {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  url: URL
  body: unknown
}
export interface ApiReply {
  status: number
  body: unknown
}

interface Call {
  params: Record<string, string>
  query: Record<string, string | undefined>
  /** Cos JSON sense comprovar: cada ruta en fixa el tipus. */
  body: unknown
}

type Routes = { [K in keyof Endpoints]: (mock: MockApi, call: Call) => Endpoints[K]['res'] }

/** Una entrada per endpoint: si el contracte en guanya un, TypeScript avisa aquí. */
const routes: Routes = {
  'POST /api/auth/login': (mock, { body }) => mock.login((body as { user_id: string }).user_id),
  'GET /api/session': (mock) => mock.session(),

  'GET /api/incidents': (mock) => mock.incidents(),
  'GET /api/incidents/:id': (mock, { params }) => mock.incident(params.id!),
  'POST /api/incidents/:id/approve': (mock, { params, body }) => mock.approve(params.id!, body as DecisionRequest),
  'POST /api/incidents/:id/reject': (mock, { params, body }) => mock.reject(params.id!, body as RejectRequest),
  'POST /api/incidents/:id/confirm-cancellation': (mock, { params, body }) =>
    mock.confirmCancellation(params.id!, body as RejectRequest),
  'POST /api/incidents/:id/recalculate': (mock, { params }) => mock.recalculate(params.id!),
  'POST /api/incidents/:id/remind': (mock, { params }) => mock.remind(params.id!),
  'POST /api/incidents/:id/actions': (mock, { params, body }) => mock.takeAction(params.id!, body as ActionRequest),

  'GET /api/agenda?from&to&study_id': (mock, { query }) => mock.agenda(query),
  'POST /api/appointments/check-move': (mock, { body }) => mock.checkMove(body as MoveRequest),
  'POST /api/appointments/move': (mock, { body }) => mock.move(body as MoveRequest & { reason: string }),

  'POST /api/appointments/create': (mock, { body }) => mock.create(body as CreateAppointmentRequest),
  'POST /api/appointments/cancel': (mock, { body }) => mock.cancel(body as { appointment_id: string; reason: string }),

  'GET /api/participants?study_id&phase': (mock, { query }) => mock.participants(query),
  'GET /api/participants/:id': (mock, { params }) => mock.participant(params.id!),
  'POST /api/participants/:id/review': (mock, { params }) => mock.reviewParticipant(params.id!),

  'GET /api/participants/:id/messages': (mock, { params }) => mock.participantMessages(params.id!),
  'POST /api/participants/:id/messages/:message_id/review': (mock, { params }) =>
    mock.reviewMessage(params.id!, params.message_id!),
  'POST /api/participants/:id/messages/:message_id/reply': (mock, { params, body }) =>
    mock.replyMessage(params.id!, params.message_id!, body as { text: string }),
  'GET /api/messages/pending': (mock) => mock.pendingMessages(),

  'GET /api/capacity?from&weeks': (mock, { query }) =>
    mock.capacity({ from: query.from, weeks: query.weeks ? Number(query.weeks) : undefined }),
  'GET /api/availability/sections': (mock) => mock.availabilitySections(),
  'POST /api/availability/blocks/preview': (mock, { body }) => mock.previewBlock(body as BlockRequest),
  'POST /api/availability/blocks': (mock, { body }) => mock.createBlock(body as BlockRequest),

  'GET /api/my-day?date': (mock, { query }) => mock.myDay(query.date),
  'PUT /api/visit-forms/:id': (mock, { params, body }) => mock.saveForm(params.id!, body as Partial<VisitForm>),
  'POST /api/visit-forms/:id/adverse-events': (mock, { params, body }) =>
    mock.addAdverseEvent(params.id!, (body as { text: string }).text),
  'POST /api/visit-forms/:id/validate': (mock, { params }) => mock.validateForm(params.id!),

  'GET /api/studies': (mock) => mock.studies(),
  'GET /api/studies/:id': (mock, { params }) => mock.study(params.id!),
  'POST /api/studies/import': (mock, { body }) => mock.importStudy(body),
  'GET /api/studies/:id/import': (mock, { params }) => mock.studyImport(params.id!),
  'POST /api/studies/import/:import_id/draft': (mock, { params }) => mock.saveStudyDraft(params.import_id!),
  'POST /api/studies/import/:import_id/activate': (mock, { params, body }) =>
    mock.activateStudy(params.import_id!, body as { start: string }),

  'GET /api/changes': (mock) => mock.changes(),

  'POST /api/portal/login': (mock, { body }) => mock.portal.login(body as { code: string; password: string }),
  'POST /api/portal/sms-code': (mock, { body }) => mock.portal.smsCode(body as { code: string }),
  'POST /api/portal/logout': (mock) => mock.portal.logout(),
  'GET /api/portal/session': (mock) => mock.portal.session(),
  'GET /api/portal/visits': (mock) => mock.portal.visits(),
  'GET /api/portal/visits/:date': (mock, { params }) => mock.portal.visit(params.date!),
  'POST /api/portal/visits/:date/confirm': (mock, { params }) => mock.portal.confirm(params.date!),
  'DELETE /api/portal/visits/:date/confirm': (mock, { params }) => mock.portal.unconfirm(params.date!),
  'GET /api/portal/requests': (mock) => mock.portal.requests(),
  'POST /api/portal/requests': (mock, { body }) => mock.portal.createRequest(body as NewPortalRequest),
  'GET /api/portal/notices': (mock) => mock.portal.notices(),
  'POST /api/portal/notices/:id/read': (mock, { params }) => mock.portal.readNotice(params.id!),
  'GET /api/portal/diary': (mock) => mock.portal.diary(),
  'POST /api/portal/diary': (mock, { body }) =>
    mock.portal.addDiaryEntry(body as NewDiaryEntry),
  'GET /api/portal/questions': (mock) => mock.portal.questions(),
  'POST /api/portal/questions': (mock, { body }) => mock.portal.ask(body as NewQuestion),
  'GET /api/portal/patient-documents': (mock) => mock.portal.patientDocuments(),
  'POST /api/portal/patient-documents': (mock, { body }) => mock.portal.addPatientDocument(body as NewPatientDocument),
  'GET /api/portal/medication': (mock) => mock.portal.medication(),
  'GET /api/portal/devices': (mock) => mock.portal.devices(),
  'POST /api/portal/devices': (mock, { body }) => mock.portal.addDevice(body as NewDevice),
  'DELETE /api/portal/devices/:id': (mock, { params }) => mock.portal.removeDevice(params.id!),
  'GET /api/portal/trials': (mock) => mock.portal.trials(),
  'GET /api/portal/relatives': (mock) => mock.portal.family(),
  'POST /api/portal/relatives': (mock, { body }) =>
    mock.portal.addRelative(body as NewRelative),
  'PUT /api/portal/relatives/:id': (mock, { params, body }) =>
    mock.portal.setPermissions(params.id!, body as { permissions: PortalPermission[]; emergency?: boolean }),
  'DELETE /api/portal/relatives/:id': (mock, { params }) => mock.portal.removeRelative(params.id!),
  'GET /api/portal/faq': (mock) => mock.portal.faq(),
  'GET /api/portal/documents': (mock) => mock.portal.documents(),

  'GET /api/audit?from&study_id&participant_id&actor': (mock, { query }) => mock.audit(query),

  'POST /api/demo/scenarios/:id': (mock, { params }) => mock.runScenario(params.id!),
  'POST /api/demo/reset': (mock) => mock.reset(),
  'POST /api/portal/demo/reset': (mock) => mock.resetFromPortal(),
}

/** Peticions que no són GET però no canvien cap dada compartida. */
const NOT_A_CHANGE: ReadonlySet<string> = new Set<keyof Endpoints>([
  'POST /api/auth/login',
  'POST /api/portal/logout',
  'POST /api/portal/sms-code',
  'POST /api/appointments/check-move',
  'POST /api/availability/blocks/preview',
])

const table = Object.entries(routes).map(([key, route]) => {
  const [method, target] = key.split(' ') as [ApiCall['method'], string]
  const path = target.split('?')[0]!
  return {
    method,
    pattern: new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
    changesData: method !== 'GET' && !NOT_A_CHANGE.has(key),
    route: route as (mock: MockApi, call: Call) => unknown,
  }
})

export const isApiPath = (path: string): boolean => path.startsWith('/api/')

const failure = (error: MockApiError): ApiReply => ({ status: error.status, body: error.body })

/** 404 si no hi ha ruta. Els errors de l'API simulada es converteixen en la seva resposta. */
export function dispatch(mock: MockApi, { method, url, body }: ApiCall): ApiReply {
  const noRoute = failure(new MockApiError(404, 'not_found', 'Aquesta adreça no existeix a l’API.'))
  for (const entry of table) {
    const match = entry.method === method ? entry.pattern.exec(url.pathname) : null
    if (!match) continue
    let params: Record<string, string>
    try {
      params = Object.fromEntries(
        Object.entries(match.groups ?? {}).map(([name, value]) => [name, decodeURIComponent(value)]),
      )
    } catch {
      return noRoute
    }
    try {
      const result = entry.route(mock, { params, query: Object.fromEntries(url.searchParams), body })
      if (entry.changesData) mock.touch()
      return { status: 200, body: result }
    } catch (error) {
      if (error instanceof MockApiError) return failure(error)
      throw error
    }
  }
  return noRoute
}

/** El mateix, a partir del cos tal com arriba per la xarxa. */
export function dispatchText(mock: MockApi, call: Omit<ApiCall, 'body'>, text: string): ApiReply {
  let body: unknown
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    return failure(new MockApiError(422, 'invalid', 'El cos no és JSON vàlid.'))
  }
  return dispatch(mock, { ...call, body })
}
