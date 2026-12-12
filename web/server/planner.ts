/**
 * Client HTTP del motor de planificació (FastAPI a 127.0.0.1:8001).
 * Només l'utilitza el servidor de demo; el navegador mai parla directament amb Python.
 */
import type { ActivityId, AppointmentStatus, ISODate, ISODateTime, RuleId, VisitId } from '@/api/contract'

export interface PlannerAppointmentInput {
  participant_id: string
  visit_id: VisitId
  activity_id: ActivityId
  start: ISODateTime
  end: ISODateTime
  resource_ids: string[]
  status: AppointmentStatus
}

export interface PlannerBlockInput {
  resource_id: string
  start: ISODateTime
  end: ISODateTime
}

export interface PlannerMoveTarget {
  participant_id: string
  visit_id: VisitId
  activity_id: ActivityId
}

export interface PlannerAvailabilityOverride {
  participant_id: string
  weekdays: number[]
  from: string
  to: string
}

export interface ReplanRequest {
  now: ISODateTime
  appointments: PlannerAppointmentInput[]
  blocks: PlannerBlockInput[]
  move: PlannerMoveTarget[]
  avoid_days: ISODate[]
  weekdays: number[]
  part: 'early' | 'late' | 'any'
  limit: number
  availability?: PlannerAvailabilityOverride
}

export interface PlannedChange {
  participant_id: string
  visit_id: VisitId
  activity_id: ActivityId
  start: ISODateTime
  end: ISODateTime
  resource_ids: string[]
}

export interface ReplanOption {
  changes: PlannedChange[]
  checks: { rule: RuleId; ok: boolean }[]
}

export interface ReplanReason {
  rules: RuleId[]
  participant_id: string | null
  visit_id: VisitId | null
}

export interface ReplanResponse {
  status: 'ok' | 'infeasible'
  options: ReplanOption[]
  reasons: ReplanReason[]
}

export interface ValidateRequest {
  now: ISODateTime
  appointments: PlannerAppointmentInput[]
  blocks: PlannerBlockInput[]
  availability?: PlannerAvailabilityOverride
}

export interface ValidateViolation {
  rule: RuleId
  participant_id: string | null
  resource_id: string | null
  task: string | null
}

export interface ValidateResponse {
  valid: boolean
  violations: ValidateViolation[]
}

export interface Planner {
  replan(request: ReplanRequest): Promise<ReplanResponse>
}

export interface HttpPlanner extends Planner {
  validate(request: ValidateRequest): Promise<ValidateResponse>
}

export const DEFAULT_ENGINE_URL = 'http://127.0.0.1:8001'
export const DEFAULT_PLANNER_TIMEOUT_MS = 15_000

async function postJson<T>(url: string, body: unknown, timeoutMs: number): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`El motor ha respost amb ${response.status}${text ? `: ${text.slice(0, 200)}` : ''}`)
  }
  return (await response.json()) as T
}

export function createHttpPlanner(
  baseUrl = DEFAULT_ENGINE_URL,
  timeoutMs = DEFAULT_PLANNER_TIMEOUT_MS,
): HttpPlanner {
  const base = baseUrl.replace(/\/+$/, '')

  return {
    async replan(request: ReplanRequest): Promise<ReplanResponse> {
      const data = await postJson<ReplanResponse>(`${base}/engine/replan`, request, timeoutMs)
      if (!data || (data.status !== 'ok' && data.status !== 'infeasible') || !Array.isArray(data.options)) {
        throw new Error('Resposta invàlida del motor a /engine/replan.')
      }
      return data
    },

    async validate(request: ValidateRequest): Promise<ValidateResponse> {
      const data = await postJson<ValidateResponse>(`${base}/engine/validate`, request, timeoutMs)
      if (!data || typeof data.valid !== 'boolean' || !Array.isArray(data.violations)) {
        throw new Error('Resposta invàlida del motor a /engine/validate.')
      }
      return data
    },
  }
}
