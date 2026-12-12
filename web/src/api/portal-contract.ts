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
  request: null
}
export interface PortalAgenda {
  /** On és dins de l'estudi: la visita de la propera data pendent. */
  stage: { position: number; total: number; name: string } | null
  visits: PortalVisitSummary[]
}

// ---------- Endpoints ----------
export interface PortalEndpoints {
  'POST /api/portal/login': { body: { code: string; password: string }; res: PortalSession } // 401 sense dir què ha fallat
  'POST /api/portal/logout': { res: { ok: true } }
  'GET /api/portal/session': { res: PortalSession }

  'GET /api/portal/visits': { res: PortalAgenda }
  'GET /api/portal/visits/:date': { res: PortalVisit }
  'POST /api/portal/visits/:date/confirm': { res: PortalVisit } // 422 si no està per confirmar
  'DELETE /api/portal/visits/:date/confirm': { res: PortalVisit }
}
