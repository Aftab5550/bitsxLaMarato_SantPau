/**
 * Contracte de l'API de la web professional. PROPOSTA de frontend, pendent d'acordar
 * amb backend (Marta) i motor (Aftab). El backend encara s'està dissenyant.
 *
 * - Dates i hores: ISO local sense zona, "2027-02-02T09:00" (Europe/Madrid). Dies: "2027-02-02".
 * - Els noms de camp van en snake_case, com els CSV oficials.
 * - El backend envia codis i dades; els textos visibles són de la web (i18n), excepte els
 *   camps de text lliure (reason, message, detail).
 * - La web NO calcula validesa: pinta el que diuen `checks`, `conflict` i `cause`.
 */

import type { Device, DiaryEntry, PatientDocument, PortalEndpoints, PortalRequest, Question } from './portal-contract'

export type ISODate = string
export type ISODateTime = string
export type VisitId = string // S, B, W4... però pot canviar segons l'estudi
export type ActivityId = string // A01..A10 a NEURO-RUTA 02
export type RuleId = string // R01..R12

// ---------- Sessió i rols ----------
export type Role = 'coordinacio' | 'responsable_seccio' | 'professional' | 'direccio'

export interface User {
  id: string
  display_name: string
  role: Role
  /** Grups de recursos que pot editar un responsable: NEU, NPS, ENF, PET, RM... */
  groups: string[]
  /** Recurs propi d'un professional (NEU01...). */
  resource_id: string | null
  logged_in_at: ISODateTime
}

export interface Session {
  user: User
  /** Rellotge simulat de la demo. Tota la web el fa servir en lloc de la data real. */
  now: ISODateTime
  /** Versió de l'agenda vigent. Puja a cada canvi aprovat. */
  agenda_version: number
  /** Comptador únic del menú Imprevistos. El calcula el backend. */
  open_incidents: number
}

// ---------- Protocol i estudis ----------
export interface Visit { id: VisitId; name: string; day_min: number; day_max: number; order: number }
export interface Activity { id: ActivityId; name: string; short_name: string; duration_min: number; groups: string[]; service: string }
/** X = obligatòria, O = opcional segons el participant, - = no es fa */
export type SoAMark = 'X' | 'O' | '-'
export interface Rule { id: RuleId; type: 'HARD' | 'SOFT'; description: string }

/** Com s'explica una prova al participant. És una dada de l'estudi: un estudi nou porta la seva. */
export interface ActivityGuide { name: string; what: string; before: string[]; bring: string[]; companion: string; after: string[]; fasting?: string; medication?: string; warn?: string[] }

export type StudyStatus = 'active' | 'to_review' | 'draft' | 'archived'
export interface StudySummary {
  id: string
  name: string
  version: string
  status: StudyStatus
  participants: number
  period: { from: ISODate; to: ISODate } | null
  /** true si és un estudi inventat per a la demo */
  example: boolean
}
export interface Study extends StudySummary {
  visits: Visit[]
  activities: Activity[]
  soa: Record<ActivityId, Record<VisitId, SoAMark>>
  rules: Rule[]
  /** Textos validats per l'equip clínic. Sense guia, el portal només diu el nom de la prova. */
  participant_guide?: Record<ActivityId, ActivityGuide>
}

export interface ResourceDemand {
  resource_id: string
  name: string
  fit: 'ok' | 'no_fit' | 'unknown'
  needed_slots: number | null
  free: { label: string; from: ISODate; to: ISODate; slots: number }[]
  note: string | null
}
export interface StudyImportPreview {
  import_id: string
  file_name: string
  study: Study
  errors: { path: string; message: string }[]
  shared_resources: ResourceDemand[]
  /** Mes d'inici que el sistema considera possible, o null */
  suggested_start: ISODate | null
}

// ---------- Recursos i disponibilitat ----------
export interface Resource { id: string; group: string; name: string; building: 'A' | 'B'; kind: 'staff' | 'equipment' | 'space' }
export type SlotStatus = 'FREE' | 'BUSY' | 'RESERVED'
/** On no hi ha cap franja, el recurs NO està disponible. */
export interface CalendarSlot { resource_id: string; start: ISODateTime; end: ISODateTime; status: SlotStatus }
export interface Block { id: string; resource_id: string; start: ISODateTime; end: ISODateTime; reason: string; incident_id: string | null }

// ---------- Cites ----------
export type AppointmentStatus = 'proposed' | 'scheduled' | 'confirmed' | 'in_progress' | 'done' | 'cancelled'
export interface Appointment {
  id: string
  study_id: string
  participant_id: string
  visit_id: VisitId
  activity_id: ActivityId
  start: ISODateTime
  end: ISODateTime
  resource_ids: string[]
  status: AppointmentStatus
  /** Validació feta per una persona: qui i quan. */
  validated: { by: string; at: ISODateTime } | null
  /** Present si la cita ja no compleix una regla. La cita no es mou sola. */
  conflict: { rule: RuleId; message: string; incident_id: string } | null
  /** El participant, o un familiar amb permís, ha dit que vindrà. No canvia `status`, que el posa l'equip. */
  participant_confirmed?: { by: string; at: ISODateTime } | null
  /** El participant ha demanat canviar-la o anul·lar-la. */
  change_requested: boolean
  result: { status: 'none' | 'pending' | 'available' | 'reviewed'; expected_at: ISODateTime | null }
  /** Presencial (per defecte) o per telèfon. */
  modality?: 'presencial' | 'telefonica'
  /** Qui la va anul·lar i per què, si està anul·lada. */
  cancelled?: { by: string; at: ISODateTime; reason: string } | null
  /** Cita que espera el resultat d'aquesta, segons les regles. Només ve a GET /api/agenda i GET /api/participants/:id. */
  needed_by?: { activity_id: ActivityId; start: ISODateTime } | null
}

export interface AgendaResponse {
  agenda_version: number
  from: ISODate
  to: ISODate
  resources: Resource[]
  slots: CalendarSlot[]
  blocks: Block[]
  appointments: Appointment[]
  /** Marge en minuts que queda ocupat després de cada cita */
  margin_after_min: number
}

export interface RuleCheck { rule: RuleId; ok: boolean; message: string | null }
export interface CreateAppointmentRequest {
  participant_id: string
  study_id: string
  visit_id: VisitId
  activity_id: ActivityId
  start: ISODateTime
  resource_ids: string[]
  modality: 'presencial' | 'telefonica'
  reason: string
}
export interface MoveRequest { appointment_id: string; start: ISODateTime; resource_ids: string[]; agenda_version: number }
export interface MoveCheck { allowed: boolean; checks: RuleCheck[]; affected_participants: string[] }

// ---------- Imprevistos i alternatives ----------
export type IncidentType =
  | 'resource_block' | 'group_block' | 'participant_request' | 'participant_availability'
  | 'result_delay' | 'availability_missing'
/** calculating: el motor treballa. expired: l'agenda ha canviat des del càlcul. */
export type IncidentStatus = 'calculating' | 'pending_decision' | 'no_solution' | 'expired' | 'resolved' | 'rejected'
export type Urgency = 'critical' | 'conflict' | 'pending_validation' | 'operational' | 'preventive' | 'info'

export interface IncidentSummary {
  id: string
  type: IncidentType
  status: IncidentStatus
  urgency: Urgency
  title: string
  detail: string
  created_at: ISODateTime
  scenario: string | null // E01..E12
  affected_participants: string[]
  affected_appointments: string[]
  /** Acció principal que ofereix el Centre de control */
  action: 'choose_alternative' | 'find_options' | 'send_reminder' | 'review_cause'
  /** Últim recordatori enviat. Només té sentit amb action = send_reminder. */
  reminder: { by: string; at: ISODateTime } | null
}

export interface AppointmentChange {
  participant_id: string
  activity_id: ActivityId
  visit_id: VisitId
  before: { start: ISODateTime; end: ISODateTime; resource_ids: string[] }
  after: { start: ISODateTime; end: ISODateTime; resource_ids: string[] }
  was_confirmed: boolean
  effect: string
}
export interface AlternativeMetrics {
  appointments_moved: number
  confirmed_moved: number
  day_changes: string[] // participants que canvien de dia
  last_activity_date: ISODate
  added_wait_min: number
  min_notice_hours: number
  extra_presential_days: number
  other_participants_affected: string[]
  /** Canvis d'edifici de més dins del mateix dia. Només amb el motor. */
  extra_building_changes?: number
  /** El recurs que queda més ple el dia de les cites noves. Només amb el motor. */
  peak_use?: { resource: string; date: ISODate; percent: number } | null
}
export interface Alternative {
  id: string
  priority: 'fewer_changes' | 'earliest' | 'more_notice' | 'fewer_days'
  summary: string
  metrics: AlternativeMetrics
  changes: AppointmentChange[]
  /** Resultat del validador independent. Buit = encara no validada. */
  checks: RuleCheck[]
  validated: boolean
}

export interface InfeasibilityCause {
  participant_id: string
  visit_id: VisitId
  rules: RuleId[]
  window: { from: ISODate; to: ISODate }
  days: { date: ISODate; available: boolean }[]
  needed_min: number
  available_min: number
  daily_max_min: number
  resource_id: string | null
}
export interface SuggestedAction {
  kind: 'ask_participant' | 'refer_to_team' | 'extraordinary_slot' | 'swap'
  applicable: boolean
  title: string
  detail: string
}

/** Una persona ha començat una de les accions suggerides. No canvia l'agenda ni tanca l'imprevist. */
export interface TakenAction {
  kind: SuggestedAction['kind']
  by: string
  at: ISODateTime
  note: string | null
}

export interface Incident extends IncidentSummary {
  /** Versió de l'agenda sobre la qual s'han calculat les alternatives */
  base_agenda_version: number
  alternatives: Alternative[] // màxim 3, totes vàlides
  /** Temps que ha trigat el motor a calcular i validar les alternatives. Sense valor, són les preparades. */
  calculated?: { ms: number } | null
  cause: InfeasibilityCause | null // només si status = no_solution
  suggested_actions: SuggestedAction[]
  taken_actions: TakenAction[]
  decision: { by: string; at: ISODateTime; alternative_id: string | null; reason: string } | null
  /** El que ha demanat el participant. Només a participant_request. */
  request?: PortalRequest | null
}

export interface DecisionRequest { alternative_id: string; reason: string; agenda_version: number }
export interface RejectRequest { reason: string }
export interface ActionRequest { kind: SuggestedAction['kind']; note: string | null }

// ---------- Participants ----------
export interface ParticipantSummary {
  id: string // codi pseudonimitzat, mai el nom
  study_id: string
  protocol_version: string
  phase: 'screening' | 'treatment' | 'completed' | 'withdrawn'
  /** Visites tancades i total, per a la barra de recorregut */
  progress: { closed: number; current: VisitId; total: number }
  next_appointment: { start: ISODateTime; activity_id: ActivityId } | null
  situation: 'ok' | 'affected' | 'change_requested'
  reviewed: { by: string; at: ISODateTime } | null
}
export interface ClinicalRecord {
  id: string
  type: 'AE' | 'CONMED' | 'NPS'
  visit_id: VisitId
  text: string
  status: 'active' | 'closed' | 'current' | 'recorded'
}
export interface Participant extends ParticipantSummary {
  d0: ISODate | null
  d0_range: { min: ISODate; preferred: ISODate; max: ISODate }
  tau: { accepted: boolean; eligible: boolean }
  max_active_min_per_day: number
  needs_companion_for_memory_tests: boolean
  availability: { weekday: number; from: string; to: string }[]
  visits: { visit_id: VisitId; window: { from: ISODate; to: ISODate } | null; status: 'pending' | 'partial' | 'scheduled' | 'in_progress' | 'completed' }[]
  appointments: Appointment[]
  clinical_records: ClinicalRecord[]
}

// ---------- Capacitat ----------
export interface CapacityWeek {
  week_start: ISODate
  /** Forats on hi cap una prova sencera amb el marge, no minuts solts */
  total_slots: number
  used: { participant_id: string; activity_id: ActivityId; at_risk: boolean }[]
}
export interface CapacityResource { resource_id: string; name: string; weekdays: number[]; weeks: CapacityWeek[] }
export interface CapacityRisk {
  participant_id: string
  resource_id: string
  next_free_date: ISODate | null
  deadline: ISODate
  detail: string
  actions: SuggestedAction[]
  /** Imprevist on es registren les accions, o null si encara no n'hi ha */
  incident_id: string | null
}
export interface CapacityResponse { resources: CapacityResource[]; risks: CapacityRisk[] }
export interface SectionAvailability {
  group: string
  name: string
  updated_at: ISODateTime
  next_month: 'ok' | 'missing'
  can_edit: boolean
  /** Imprevist obert perquè falta el calendari (E08), on s'envia el recordatori */
  incident_id: string | null
}
export interface BlockRequest { resource_id: string; start: ISODateTime; end: ISODateTime; reason: string }
export interface BlockPreview { affected: Appointment[] }

// ---------- El meu dia i plantilles ----------
export interface TemplateField {
  id: string
  kind: 'text' | 'adverse_events' | 'medication' | 'results' | 'vitals' | 'scores'
  label: string
  required: boolean
}
export interface AdverseEventEntry {
  record_id: string
  text: string
  /** null = nou, afegit en aquesta visita */
  previous_status: 'active' | 'closed' | null
  /** null = encara no revisat en aquesta visita; impedeix validar */
  current_status: 'active' | 'resolved' | null
}
export interface MedicationEntry { record_id: string; text: string; change: 'same' | 'changed' | 'stopped' | null }
export interface VisitForm {
  id: string
  appointment_id: string
  participant_id: string
  visit_id: VisitId
  specialty: 'neurology' | 'nursing' | 'neuropsychology'
  status: 'draft' | 'validated'
  saved_at: ISODateTime | null
  fields: TemplateField[]
  values: Record<string, string>
  adverse_events: AdverseEventEntry[]
  medication: MedicationEntry[]
  previous_results: { label: string; value: string }[]
  /** Identificadors del que falta per poder validar. Buit = es pot validar. */
  missing: string[]
}
export interface MyDay {
  date: ISODate
  resource_id: string
  today: Appointment[]
  upcoming: Appointment[]
  circuit: { appointment: Appointment; mine: boolean }[]
  form: VisitForm | null
}

// ---------- Registre ----------
/** El que escriu el participant des del portal. */
export type ParticipantMessage = { kind: 'diary'; entry: DiaryEntry } | { kind: 'question'; question: Question }
  | { kind: 'document'; document: PatientDocument } | { kind: 'device'; device: Device }
/** Anotacions sense revisar i consultes sense resposta */
export interface PendingMessages { participant_id: string; diary: number; questions: number; /** Documents i dispositius */ shared: number; severe: boolean }

export interface AuditEntry {
  id: string
  at: ISODateTime
  actor: string
  actor_kind: 'person' | 'engine' | 'participant'
  action: string
  title: string
  detail: string
  affects: string[]
  before: string | null
  after: string | null
  reason: string | null
  impact: string | null
  validation: 'not_needed' | 'pending' | 'approved' | 'rejected'
  incident_id: string | null
}

// ---------- Errors ----------
/** 401 sense sessió, 403 sense permís, 404, 409 agenda canviada, 422 dades no vàlides */
export interface ApiError { code: 'unauthorized' | 'forbidden' | 'not_found' | 'agenda_changed' | 'already_decided' | 'invalid'; message: string; agenda_version?: number }

// ---------- Endpoints ----------
/** Els de `/api/portal/*` són a `portal-contract.ts`. */
export interface Endpoints extends PortalEndpoints {
  'POST /api/auth/login': { body: { user_id: string }; res: Session } // a la demo es tria el rol; el login real el decideix backend
  'GET /api/session': { res: Session }

  /** Puja cada cop que canvien les dades. No demana sessió. Serveix per refrescar quan el canvi ve d'un altre aparell. */
  'GET /api/changes': { res: { revision: number } }

  'GET /api/incidents': { res: IncidentSummary[] } // oberts, ordenats per urgència
  'GET /api/incidents/:id': { res: Incident }
  'POST /api/incidents/:id/approve': { body: DecisionRequest; res: Incident } // 409 agenda_changed o already_decided
  'POST /api/incidents/:id/reject': { body: RejectRequest; res: Incident }
  /** Anul·la les cites de la petició. 422 si el participant no ho ha demanat. */
  'POST /api/incidents/:id/confirm-cancellation': { body: RejectRequest; res: Incident }
  'POST /api/incidents/:id/recalculate': { res: Incident } // torna status = calculating
  'POST /api/incidents/:id/remind': { res: IncidentSummary }
  'POST /api/incidents/:id/actions': { body: ActionRequest; res: Incident } // 422 si no és una acció suggerida i aplicable

  'GET /api/agenda?from&to&study_id': { res: AgendaResponse }
  'POST /api/appointments/check-move': { body: MoveRequest; res: MoveCheck }
  'POST /api/appointments/move': { body: MoveRequest & { reason: string }; res: AgendaResponse }
  'POST /api/appointments/create': { body: CreateAppointmentRequest; res: AgendaResponse }
  'POST /api/appointments/cancel': { body: { appointment_id: string; reason: string }; res: AgendaResponse }

  'GET /api/participants?study_id&phase': { res: ParticipantSummary[] }
  'GET /api/participants/:id': { res: Participant }
  'POST /api/participants/:id/review': { res: ParticipantSummary }
  'GET /api/participants/:id/messages': { res: ParticipantMessage[] } // el més nou, primer
  'POST /api/participants/:id/messages/:message_id/review': { res: ParticipantMessage } // tot menys les consultes
  'POST /api/participants/:id/messages/:message_id/reply': { body: { text: string }; res: ParticipantMessage }
  'GET /api/messages/pending': { res: PendingMessages[] } // els greus, primer

  'GET /api/capacity?from&weeks': { res: CapacityResponse }
  'GET /api/availability/sections': { res: SectionAvailability[] }
  'POST /api/availability/blocks/preview': { body: BlockRequest; res: BlockPreview }
  'POST /api/availability/blocks': { body: BlockRequest; res: Block } // 403 si no és de la seva secció

  'GET /api/my-day?date': { res: MyDay }
  'PUT /api/visit-forms/:id': { body: Partial<VisitForm>; res: VisitForm }
  'POST /api/visit-forms/:id/adverse-events': { body: { text: string }; res: VisitForm } // l'identificador el posa l'API
  'POST /api/visit-forms/:id/validate': { res: VisitForm } // 422 si missing no és buit

  'GET /api/studies': { res: StudySummary[] }
  'GET /api/studies/:id': { res: Study }
  'POST /api/studies/import': { body: unknown; res: StudyImportPreview } // el JSON de l'estudi; no activa res
  'GET /api/studies/:id/import': { res: StudyImportPreview } // per continuar la revisió d'un estudi encara no actiu
  'POST /api/studies/import/:import_id/draft': { res: StudySummary }
  'POST /api/studies/import/:import_id/activate': { body: { start: ISODate }; res: StudySummary }

  'GET /api/audit?from&study_id&participant_id&actor': { res: AuditEntry[] }

  // Només a la demo
  'POST /api/demo/scenarios/:id': { res: Incident } // E01..E06
  'POST /api/demo/reset': { res: Session }
}
