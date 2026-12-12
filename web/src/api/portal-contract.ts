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
export interface PortalStep { start: ISODateTime; end: ISODateTime; building: 'A' | 'B'; guide: ActivityGuide }
export interface PortalVisit extends PortalVisitSummary {
  steps: PortalStep[]
  confirmed: { by: string; at: ISODateTime } | null
  /** La darrera petició sobre aquest dia */
  request: PortalRequest | null
}
export interface PortalAgenda {
  /** On és dins de l'estudi: la visita de la propera data pendent. */
  stage: { position: number; total: number; name: string } | null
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
/** Es demana per dia de visita sencer. Les cites no es mouen fins que l'equip ho decideix. */
export interface NewPortalRequest {
  visit_date: ISODate
  kind: RequestKind
  reason: RequestReason
  note: string
  /** null només en una anul·lació */
  preferences: RequestPreferences | null
}
export interface PortalRequest extends NewPortalRequest {
  id: string
  created_at: ISODateTime
  created_by: string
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
  kind: 'reminder' | 'moved' | 'cancelled' | 'request_rejected' | 'question_answered' | 'diary_reviewed'
  visit_date: ISODate | null
  previous_date: ISODate | null
  detail: string | null
}

// ---------- Diari, consultes i contingut autoritzat ----------
export type DiaryTopic =
  | 'sleep' | 'memory' | 'mood' | 'fall' | 'headache' | 'dizziness' | 'new_medication' | 'emergency' | 'other'
export type Severity = 'mild' | 'moderate' | 'severe'
/** Només el veuen el participant i l'equip, mai un familiar. El text arriba tal com l'han escrit: no és HTML. */
export interface DiaryEntry {
  id: string
  at: ISODateTime
  topics: DiaryTopic[]
  severity: Severity
  text: string
  reviewed: { by: string; at: ISODateTime } | null
}
export interface Question {
  id: string
  at: ISODateTime
  text: string
  answer: { by: string; at: ISODateTime; text: string } | null
}
/** El que no té autorització no surt mai de l'API. */
export interface FaqEntry { id: string; question: string; answer: string; keywords: string[]; authorized: { by: string; at: ISODate } }
export interface PortalDocument { id: string; title: string; version: string; body: string[]; authorized: { by: string; at: ISODate } }

// ---------- Família ----------
export type Relation = 'daughter' | 'son' | 'partner' | 'sibling' | 'carer' | 'other'
/** Es demana la relació i mai el nom: així no s'hi desa cap dada personal. */
export interface Relative {
  id: string
  /** "Filla de P001" */
  label: string
  relation: Relation
  code: string
  permissions: PortalPermission[]
  last_login: ISODateTime | null
}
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
  'POST /api/portal/logout': { res: { ok: true } }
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
  'POST /api/portal/diary': { body: Pick<DiaryEntry, 'topics' | 'severity' | 'text'>; res: DiaryEntry }
  'GET /api/portal/questions': { res: Question[] }
  'POST /api/portal/questions': { body: { text: string }; res: Question }

  // 403 per als familiars. `manage_appointments` afegeix `view_agenda`.
  'GET /api/portal/relatives': { res: Family }
  'POST /api/portal/relatives': { body: Pick<Relative, 'relation' | 'permissions'>; res: Family }
  'PUT /api/portal/relatives/:id': { body: { permissions: PortalPermission[] }; res: Family }
  'DELETE /api/portal/relatives/:id': { res: Family } // la seva sessió rep 401 a la petició següent

  'GET /api/portal/faq': { res: FaqEntry[] }
  'GET /api/portal/documents': { res: PortalDocument[] }
}
