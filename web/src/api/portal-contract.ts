/**
 * Contracte de la part del participant i la família. PROPOSTA de frontend, com `contract.ts`.
 *
 * - El participant surt sempre de la sessió: cap endpoint accepta un codi de participant.
 * - Tipus propis i mínims: ni recursos, ni regles, ni resultats, ni registres clínics.
 */
import type { ISODateTime } from './contract'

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

// ---------- Endpoints ----------
export interface PortalEndpoints {
  'POST /api/portal/login': { body: { code: string; password: string }; res: PortalSession } // 401 sense dir què ha fallat
  'POST /api/portal/logout': { res: { ok: true } }
  'GET /api/portal/session': { res: PortalSession }
}
