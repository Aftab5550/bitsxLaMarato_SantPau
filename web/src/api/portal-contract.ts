/**
 * Contracte de la part del participant i la família. PROPOSTA de frontend, com `contract.ts`.
 *
 * - El participant surt sempre de la sessió: cap endpoint accepta un codi de participant.
 * - Tipus propis i mínims: ni recursos, ni regles, ni resultats, ni registres clínics.
 */
import type { ActivityGuide, ISODate, ISODateTime } from './contract'

// ---------- Sessió ----------
export type PortalPermission = 'view_agenda' | 'receive_reminders' | 'manage_appointments'

export interface PortalSession {
  account_id: string
  kind: 'participant' | 'relative'
  /** "P001" o "Filla de P001". Mai un nom. */
  label: string
  participant_id: string
  permissions: PortalPermission[]
  /** Rellotge simulat de la demo, el mateix que la web professional. */
  now: ISODateTime
  logged_in_at: ISODateTime
}

// ---------- Visites ----------
/** Una visita són totes les proves del participant en un dia. */
export type PortalVisitState =
  | 'to_confirm' | 'confirmed' | 'under_review' | 'change_requested' | 'in_progress' | 'done' | 'cancelled'

export interface PortalVisitSummary {
  date: ISODate
  visit_name: string
  /** Dia 2 de 4 de la mateixa visita de l'estudi */
  day_number: number
  day_count: number
  /** 15 minuts abans de la primera prova */
  arrival: ISODateTime
  ends_at: ISODateTime
  buildings: ('A' | 'B')[]
  state: PortalVisitState
  can_confirm: boolean
  can_request: boolean
}
/** `id` és el de la cita: serveix per demanar el canvi d'una sola prova. */
export interface PortalStep { id: string; start: ISODateTime; end: ISODateTime; building: 'A' | 'B'; guide: ActivityGuide }
export interface PortalVisit extends PortalVisitSummary {
  steps: PortalStep[]
  confirmed: { by: string; at: ISODateTime } | null
  /** La darrera petició sobre aquest dia */
  request: PortalRequest | null
}
export interface StudyStage {
  position: number
  name: string
  /** Primer dia de la visita. null si encara no està programada. */
  date: ISODate | null
  state: 'done' | 'now' | 'next'
}
export interface PortalAgenda {
  /** On és dins de l'estudi: la visita de la propera data pendent. */
  stage: { position: number; total: number; name: string } | null
  /** Totes les visites de l'estudi, per ordre. Buit si encara no en té cap de programada. */
  stages: StudyStage[]
  visits: PortalVisitSummary[]
}

// ---------- Peticions ----------
export type RequestKind = 'change_day' | 'change_time' | 'cancel'
export type RequestReason = 'ill' | 'other_appointment' | 'companion' | 'other'
export interface RequestPreferences {
  /** 1 = dilluns. Buit: qualsevol dia. */
  weekdays: number[]
  /** Abans o després de les 11.00 */
  part: 'early' | 'late' | 'any'
}
/** A qui s'avisaria per WhatsApp. A la demo no s'envia res. */
export type TeamContact = 'unit' | 'coordination'
/** Es demana per a tot el dia o per a una sola prova. Les cites no es mouen fins que l'equip ho decideix. */
export interface NewPortalRequest {
  visit_date: ISODate
  kind: RequestKind
  reason: RequestReason
  note: string
  /** null només en una anul·lació */
  preferences: RequestPreferences | null
  /** Només aquesta prova. Sense, tot el dia. */
  appointment_id?: string | null
  whatsapp?: TeamContact[]
}
export interface PortalRequest extends NewPortalRequest {
  id: string
  created_at: ISODateTime
  created_by: string
  /** Nom de la prova, si només en demana una */
  appointment_name: string | null
  status: 'sent' | 'in_review' | 'moved' | 'cancelled' | 'rejected'
  new_date: ISODate | null
  /** Motiu del rebuig, escrit per l'equip per al participant */
  answer: string | null
}

// ---------- Avisos ----------
export interface PortalNotice {
  id: string
  at: ISODateTime
  /** Per compte: el familiar i el participant no comparteixen els llegits. */
  read: boolean
  /** També s'enviaria per SMS. A la demo no se n'envia cap. */
  sms: boolean
  kind:
    | 'reminder' | 'moved' | 'cancelled' | 'request_rejected' | 'question_answered' | 'diary_reviewed'
    | 'document_reviewed' | 'device_accepted'
  visit_date: ISODate | null
  previous_date: ISODate | null
  detail: string | null
  /** Proves que canvien quan la resta de la visita es manté. Sense valor, es mou tota la visita. */
  tests?: string | null
}

// ---------- Diari, consultes i contingut autoritzat ----------
export type DiaryTopic =
  | 'sleep' | 'memory' | 'mood' | 'fall' | 'headache' | 'dizziness' | 'new_medication' | 'emergency' | 'other'
export type Severity = 'mild' | 'moderate' | 'severe'
export interface Review { by: string; at: ISODateTime }
/** Només el veuen el participant i l'equip, mai un familiar. El text arriba tal com l'han escrit: no és HTML. */
export interface DiaryEntry {
  id: string
  at: ISODateTime
  topics: DiaryTopic[]
  severity: Severity
  text: string
  /** També s'enviaria a La Meva Salut. A la demo és una simulació. */
  meva_salut: boolean
  reviewed: Review | null
}
export type QuestionTopic = 'visit' | 'medication' | 'study' | 'illness' | 'other'
export interface Question {
  id: string
  at: ISODateTime
  topic: QuestionTopic
  text: string
  answer: { by: string; at: ISODateTime; text: string } | null
}
/** El que no té autorització no surt mai de l'API. */
export interface FaqEntry { id: string; group: 'visits' | 'illness'; question: string; answer: string; keywords: string[]; authorized: { by: string; at: ISODate } }
export type NewDiaryEntry = Pick<DiaryEntry, 'topics' | 'severity' | 'text'> & { meva_salut?: boolean }
/** Sense tema, "altres". */
export type NewQuestion = { text: string; topic?: QuestionTopic }
export interface PortalDocument { id: string; title: string; version: string; body: string[]; authorized: { by: string; at: ISODate } }

// ---------- Material, dispositius i estudi. Només del participant i l'equip ----------
export type DocumentType =
  | 'report' | 'prescription' | 'blood_test' | 'imaging' | 'medication_list' | 'specialist' | 'other'
export interface PatientDocument {
  id: string
  at: ISODateTime
  type: DocumentType
  center: string
  test_date: ISODate
  note: string
  /** Només el nom: a la demo el fitxer no surt del dispositiu. */
  file_name: string
  /** Comprovació simulada */
  security_checked: boolean
  reviewed: Review | null
}
export type NewPatientDocument = Pick<PatientDocument, 'type' | 'center' | 'test_date' | 'note' | 'file_name'>

/** Només lectura i d'exemple: en real vindria de la recepta electrònica. */
export interface Medication { id: string; name: string; dose: string; when: string; since: ISODate; by: string }

export type DeviceType = 'watch' | 'band' | 'tablet' | 'blood_pressure' | 'pill_box' | 'other'
export type DeviceOrigin = 'own' | 'team'
export interface Device {
  id: string
  at: ISODateTime
  type: DeviceType
  model: string
  origin: DeviceOrigin
  since: ISODate
  reviewed: Review | null
}
export type NewDevice = Pick<Device, 'type' | 'model' | 'origin' | 'since'>

export interface TrialTest { name: string; place: string; dates: ISODate[] }
export interface Trial {
  id: string
  name: string
  about: string
  from: ISODate
  /** null: en curs */
  to: ISODate | null
  example: boolean
  team: { name: string; role: string }[]
  places: string[]
  treatment: string
  tests: TrialTest[]
}

// ---------- Família ----------
export type Relation = 'daughter' | 'son' | 'partner' | 'sibling' | 'carer' | 'other'
/** El nom i el telèfon només els veu el participant: no surten ni al registre ni a la web professional. */
export interface Relative {
  id: string
  /** "Filla de P001" */
  label: string
  relation: Relation
  name: string
  phone: string
  /** Com a molt, un per participant */
  emergency: boolean
  code: string
  permissions: PortalPermission[]
  last_login: ISODateTime | null
}
export type NewRelative = Pick<Relative, 'relation' | 'permissions'> & Partial<Pick<Relative, 'name' | 'phone' | 'emergency'>>
export interface AccessEvent {
  at: ISODateTime
  actor: string
  kind: 'login' | 'relative_added' | 'relative_removed' | 'permissions_changed' | 'visit_confirmed' | 'request_sent'
  detail: string | null
}
export interface Family { relatives: Relative[]; history: AccessEvent[] }

// ---------- Endpoints ----------
export interface PortalEndpoints {
  'POST /api/portal/login': { body: { code: string; password: string }; res: PortalSession } // 401 sense dir què ha fallat
  /** Simulació: el codi de l'SMS torna a la resposta. Serveix un sol cop, com a contrasenya. */
  'POST /api/portal/sms-code': { body: { code: string }; res: { example_code: string } }
  'POST /api/portal/logout': { res: { ok: true } }
  /** Només a la demo: torna totes les dades al principi, també les de la web professional. */
  'POST /api/portal/demo/reset': { res: { ok: true } }
  'GET /api/portal/session': { res: PortalSession }

  'GET /api/portal/visits': { res: PortalAgenda }
  'GET /api/portal/visits/:date': { res: PortalVisit }
  'POST /api/portal/visits/:date/confirm': { res: PortalVisit } // 422 si no està per confirmar
  'DELETE /api/portal/visits/:date/confirm': { res: PortalVisit }

  'GET /api/portal/requests': { res: PortalRequest[] }
  'POST /api/portal/requests': { body: NewPortalRequest; res: PortalRequest } // 409 already_decided si ja n'hi ha una d'oberta
  'GET /api/portal/notices': { res: PortalNotice[] }
  'POST /api/portal/notices/:id/read': { res: PortalNotice }

  // 403 per als familiars, tinguin els permisos que tinguin
  'GET /api/portal/diary': { res: DiaryEntry[] }
  'POST /api/portal/diary': { body: NewDiaryEntry; res: DiaryEntry }
  'GET /api/portal/questions': { res: Question[] }
  'POST /api/portal/questions': { body: NewQuestion; res: Question }
  'GET /api/portal/patient-documents': { res: PatientDocument[] }
  'POST /api/portal/patient-documents': { body: NewPatientDocument; res: PatientDocument }
  'GET /api/portal/medication': { res: Medication[] }
  'GET /api/portal/devices': { res: Device[] }
  'POST /api/portal/devices': { body: NewDevice; res: Device }
  'DELETE /api/portal/devices/:id': { res: Device[] }
  'GET /api/portal/trials': { res: Trial[] } // el que està en curs, primer

  // 403 per als familiars. `manage_appointments` afegeix `view_agenda`.
  'GET /api/portal/relatives': { res: Family }
  'POST /api/portal/relatives': { body: NewRelative; res: Family }
  'PUT /api/portal/relatives/:id': { body: { permissions: PortalPermission[]; emergency?: boolean }; res: Family }
  'DELETE /api/portal/relatives/:id': { res: Family } // la seva sessió rep 401 a la petició següent

  'GET /api/portal/faq': { res: FaqEntry[] }
  'GET /api/portal/documents': { res: PortalDocument[] }
}
