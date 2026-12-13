/**
 * API simulada: estat en memòria i regles de la demo. No és el motor ni el validador real.
 * Només el coneixen les rutes simulades (`routes.ts`), que serveixen MSW o el servidor de demo. Quan hi hagi backend, aquesta carpeta sobra.
 */
import type {
  ActionRequest, AgendaResponse, Alternative, Appointment, AppointmentChange, AuditEntry, Block, BlockPreview, BlockRequest,
  CapacityResponse, DecisionRequest, Incident, IncidentSummary, ISODateTime, MoveCheck, MoveRequest, CreateAppointmentRequest, MyDay, Participant,
  ParticipantSummary, RejectRequest, ResourceDemand, RuleCheck, SectionAvailability, Session, Study, StudyImportPreview, StudySummary,
  Urgency, VisitForm,
} from '@/api/contract'
import type { PortalRequest } from '@/api/portal-contract'
import { can, type Action, type Target } from '@/app/permissions'
import {
  addDays, addMinutes, dayOf, daysBetween, formatDayLong, formatDayMonth, formatDayTime, formatOfDay, formatTimeRange,
  minutesBetween, startOfWeek,
} from '@/lib/dates'
import { formatList } from '@/lib/text'
import agendaJson from './data/agenda.json'
import agendaExtraJson from './data/agenda-extra.json'
import auditJson from './data/audit.json'
import capacityJson from './data/capacity.json'
import incidentE05Json from './data/incident-e05.json'
import incidentsJson from './data/incidents.json'
import myDayJson from './data/my-day.json'
import participantsJson from './data/participants.json'
import participantsExtraJson from './data/participants-extra.json'
import sectionsJson from './data/sections.json'
import sessionsJson from './data/sessions.json'
import studiesJson from './data/studies.json'
import importPreviewJson from './data/study-import-preview.json'
import type { Planner, ReplanRequest, ValidateRequest } from '../../server/planner'
import { toAlternatives } from './alternatives'
import { invalid, MockApiError, notFound } from './errors'
import { createPortalApi, describeRequest, requestAlternatives } from './portal'
import { readStudyFile, sameProtocol } from './study-file'

export { MockApiError }

export const CALCULATING_MS = 2000

const URGENCY_ORDER: Urgency[] = ['critical', 'conflict', 'pending_validation', 'operational', 'preventive', 'info']

export interface Data {
  agenda: AgendaResponse
  audit: AuditEntry[]
  capacity: CapacityResponse
  incidents: Incident[]
  myDay: MyDay
  participants: Participant[]
  sections: SectionAvailability[]
  studies: Study[]
  imports: StudyImportPreview[]
}

// TypeScript infereix `string` on el contracte té unions: el tipus es fixa aquí, un sol cop.
const seed = <T>(json: unknown): T => structuredClone(json) as T

/**
 * Estudi d'exemple que ja està en marxa, amb el mateix protocol: els seus sis pacients (P011-P016) són en fases
 * diferents. Els del repte (P001-P010) comencen tots el febrer del 2027. Ho genera `scripts/generate-example-study.py`.
 */
const exampleStudy = (study: Study, participants: Participant[]): Study => {
  return {
    ...structuredClone(study), id: 'NEURO-RUTA-01', name: 'NEURO-RUTA 01', participants: participants.length,
    period: { from: '2026-07-20', to: '2027-07-30' }, example: true,
    // Aquests pacients no tenen l'app: no els cal la guia.
    participant_guide: undefined,
  }
}

const initialData = (): Data => ({
  agenda: ((agenda: AgendaResponse) => ({
    ...agenda,
    appointments: [...agenda.appointments, ...seed<Appointment[]>(agendaExtraJson)],
  }))(seed(agendaJson)),
  audit: seed(auditJson),
  capacity: seed(capacityJson),
  incidents: seed(incidentsJson),
  myDay: seed(myDayJson),
  participants: [...seed<Participant[]>(participantsJson), ...seed<Participant[]>(participantsExtraJson)],
  sections: seed(sectionsJson),
  studies: ((studies: Study[]) => [...studies, exampleStudy(studies[0]!, seed(participantsExtraJson))])(seed(studiesJson)),
  imports: [seed(importPreviewJson)],
})

const sessions = seed<Session[]>(sessionsJson)
const importPreview = seed<StudyImportPreview>(importPreviewJson)

type Placement = Pick<Appointment, 'id' | 'participant_id' | 'start' | 'end' | 'resource_ids'>

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart < bEnd && bStart < aEnd
const isClosed = (incident: Incident) => incident.status === 'resolved' || incident.status === 'rejected'
const isLive = (appointment: Appointment) => appointment.status !== 'cancelled'
const isFuture = (appointment: Appointment) => !['cancelled', 'done', 'in_progress'].includes(appointment.status)

/** Durada de la prova més el marge: PET de 120 min i ressonància de 50. */
const SLOT_MINUTES: Record<string, number> = { PET01: 130, RM01: 60 }

export interface MockApiOptions {
  userId?: string | null
  onUserChange?: (userId: string) => void
  portalId?: string | null
  onPortalChange?: (portalId: string | null) => void
  /** Rellotge real, només per a la durada de "calculating". */
  clock?: () => number
  /** Motor real de planificació. Sense ell, s'usen les alternatives preparades. */
  planner?: Planner
}

/** Qui fa la petició: usuari de la web professional i compte del portal. */
export interface Identity {
  userId: string | null
  portalId: string | null
}

export function createMockApi({
  userId = null, onUserChange, portalId = null, onPortalChange, clock = Date.now, planner,
}: MockApiOptions = {}) {
  let data = initialData()
  let currentUserId = userId
  let currentPortalId = portalId
  let revision = 0
  let sequence = 0
  let warm = false
  let calculationSeq = 0
  const readyAt = new Map<string, number>()
  const activeCalculation = new Map<string, number>()

  // ---------- Identitat i canvis ----------

  /** Executa una petició com una altra identitat. El servidor de demo n'atén moltes amb les mateixes dades. */
  const runAs = <T>(identity: Identity, work: () => T): { result: T; identity: Identity } => {
    const previous: Identity = { userId: currentUserId, portalId: currentPortalId }
    currentUserId = identity.userId
    currentPortalId = identity.portalId
    try {
      const result = work()
      return { result, identity: { userId: currentUserId, portalId: currentPortalId } }
    } finally {
      currentUserId = previous.userId
      currentPortalId = previous.portalId
    }
  }

  const touch = () => {
    revision += 1
  }

  /** Puja amb cada canvi i no baixa mai, tampoc en restablir. No demana sessió. */
  const changes = () => ({ revision })

  // ---------- Sessió ----------

  const baseSession = (): Session => {
    const session = sessions.find((item) => item.user.id === currentUserId)
    if (!session) throw new MockApiError(401, 'unauthorized', 'Cal entrar per continuar.')
    return session
  }

  const session = (): Session => ({
    ...structuredClone(baseSession()),
    agenda_version: data.agenda.agenda_version,
    open_incidents: data.incidents.filter(
      (item) => !isClosed(item) && (item.urgency === 'critical' || item.urgency === 'pending_validation'),
    ).length,
  })

  const now = (): ISODateTime => baseSession().now
  const userName = () => baseSession().user.display_name

  const authorize = (action: Action, target?: Target) => {
    if (!can(baseSession().user, action, target)) {
      throw new MockApiError(403, 'forbidden', 'El teu rol no permet aquesta acció.')
    }
  }

  // ---------- Ajudes ----------

  const log = (entry: Pick<AuditEntry, 'action' | 'title' | 'detail'> & Partial<AuditEntry>) => {
    sequence += 1
    data.audit.unshift({
      id: `LOG-N${sequence}`,
      // Una acció del portal porta el seu autor: no té sessió professional.
      at: entry.at ?? now(),
      actor: entry.actor ?? userName(),
      actor_kind: 'person',
      affects: [],
      before: null,
      after: null,
      reason: null,
      impact: null,
      validation: 'not_needed',
      incident_id: null,
      ...entry,
    })
  }

  const requireReason = (reason: unknown): string => {
    if (typeof reason !== 'string' || reason.trim() === '') throw invalid('Cal escriure el motiu.')
    return reason.trim()
  }

  const findAppointment = (id: string): Appointment => {
    const found = data.agenda.appointments.find((item) => item.id === id)
    if (!found) throw notFound(`No existeix la cita ${id}.`)
    return found
  }

  const appointmentOf = (change: AppointmentChange): Appointment => {
    const found = data.agenda.appointments.find(
      (item) =>
        item.participant_id === change.participant_id &&
        item.visit_id === change.visit_id &&
        item.activity_id === change.activity_id,
    )
    if (!found) throw notFound(`No existeix la cita de ${change.participant_id}.`)
    return found
  }

  /** La mateixa cita surt a l'agenda, a la fitxa i a El meu dia: es canvia a tot arreu alhora. */
  const updateAppointment = (id: string, change: (appointment: Appointment) => void) => {
    const copies = [
      ...data.agenda.appointments,
      ...data.participants.flatMap((item) => item.appointments),
      ...data.myDay.today,
      ...data.myDay.upcoming,
      ...data.myDay.circuit.map((item) => item.appointment),
    ]
    for (const copy of copies) if (copy.id === id) change(copy)
  }

  /** Recalcula el que depèn de les cites. Els participants sense cites a les dades no es toquen. */
  const refreshParticipants = () => {
    const demoStart = sessions[0]!.now
    for (const participant of data.participants) {
      if (participant.appointments.length === 0) continue
      const next = participant.appointments
        .filter((item) => isFuture(item) && item.start > demoStart)
        .sort((a, b) => a.start.localeCompare(b.start))[0]
      participant.next_appointment = next ? { start: next.start, activity_id: next.activity_id } : null
      participant.situation = participant.appointments.some((item) => item.conflict)
        ? 'affected'
        : participant.appointments.some((item) => item.change_requested)
          ? 'change_requested'
          : 'ok'
    }
  }

  /** Porta el forat de capacitat a la setmana nova si la cita canvia de setmana. */
  const moveCapacity = (appointment: Appointment, toStart: ISODateTime) => {
    for (const resource of data.capacity.resources) {
      if (!appointment.resource_ids.includes(resource.resource_id)) continue
      const from = resource.weeks.find((week) => week.week_start === startOfWeek(appointment.start))
      const to = resource.weeks.find((week) => week.week_start === startOfWeek(toStart))
      if (!from || !to || from === to) continue
      const index = from.used.findIndex(
        (item) => item.participant_id === appointment.participant_id && item.activity_id === appointment.activity_id,
      )
      if (index >= 0) to.used.push(...from.used.splice(index, 1))
    }
  }

  /** La reserva oficial de la cita (que inclou el marge) queda lliure. */
  const releaseSlots = (current: Appointment) => {
    for (const slot of data.agenda.slots) {
      if (
        slot.status === 'RESERVED' &&
        current.resource_ids.includes(slot.resource_id) &&
        overlaps(slot.start, slot.end, current.start, current.end)
      ) {
        slot.status = 'FREE'
      }
    }
  }

  const place = (id: string, start: ISODateTime, end: ISODateTime, resourceIds: string[]) => {
    const current = findAppointment(id)
    const shift = daysBetween(current.start, start)
    releaseSlots(current)
    moveCapacity(current, start)
    updateAppointment(id, (appointment) => {
      appointment.start = start
      appointment.end = end
      appointment.resource_ids = [...resourceIds]
      appointment.conflict = null
      // Moure-la respon la petició, i el participant ha de tornar a dir que vindrà.
      appointment.change_requested = false
      appointment.participant_confirmed = null
      if (appointment.status === 'confirmed') appointment.status = 'scheduled'
      const expected = appointment.result.expected_at
      if (expected) appointment.result.expected_at = `${addDays(dayOf(expected), shift)}${expected.slice(10)}`
    })
  }

  /**
   * Comprovació simulada: franges lliures, bloquejos, solapaments i marge de 10 minuts.
   * `moving` són les cites que es mouen alhora i, per tant, deixen lliure el seu lloc.
   */
  const placementProblems = (placement: Placement, moving: ReadonlySet<string>) => {
    const margin = data.agenda.margin_after_min
    const busyUntil = addMinutes(placement.end, margin)
    const others = data.agenda.appointments.filter((item) => isLive(item) && !moving.has(item.id))
    const messages: string[] = []
    const affected = new Set<string>()

    for (const resourceId of placement.resource_ids) {
      const resource = data.agenda.resources.find((item) => item.id === resourceId)
      if (!resource) throw invalid(`No existeix el recurs ${resourceId}.`)

      // Una franja reservada compta com a lliure: si la té una altra cita, ja ho diu el solapament.
      const slots = data.agenda.slots
        .filter((slot) => slot.resource_id === resourceId && slot.status !== 'BUSY')
        .sort((a, b) => a.start.localeCompare(b.start))
      let covered = placement.start
      for (const slot of slots) {
        if (slot.start <= covered && slot.end > covered) covered = slot.end
      }
      const blocked = data.agenda.blocks.some(
        (block) => block.resource_id === resourceId && overlaps(placement.start, busyUntil, block.start, block.end),
      )
      if (blocked || covered < busyUntil) messages.push(`${resource.name} no està disponible a l’hora prevista.`)

      for (const other of others) {
        if (!other.resource_ids.includes(resourceId)) continue
        if (overlaps(placement.start, busyUntil, other.start, addMinutes(other.end, margin))) {
          const when = formatTimeRange(other.start, other.end)
          messages.push(`${resource.name} ja té una cita de ${other.participant_id}, de ${when}.`)
          affected.add(other.participant_id)
        }
      }
    }
    for (const other of others) {
      if (
        other.participant_id === placement.participant_id &&
        overlaps(placement.start, placement.end, other.start, other.end)
      ) {
        messages.push(`${placement.participant_id} ja té una altra cita de ${formatTimeRange(other.start, other.end)}.`)
      }
    }
    return { messages, affected }
  }

  const fitsInAgenda = (alternative: Alternative): boolean => {
    const moves = alternative.changes.map((change): Placement => ({ ...appointmentOf(change), ...change.after }))
    const moving = new Set(moves.map((move) => move.id))
    return (
      // Una cita anul·lada no es pot tornar a posar a l'agenda movent-la.
      alternative.changes.every((change) => isLive(appointmentOf(change))) &&
      moves.every((move) => placementProblems(move, moving).messages.length === 0)
    )
  }

  // ---------- Imprevistos ----------

  /**
   * No hi ha motor: es recuperen les alternatives de les dades i es treuen les que ja no
   * hi caben amb l'agenda actual, perquè mai se n'ofereixi una d'impossible.
   */
  const finishCalculation = (incident: Incident) => {
    const { request } = incident
    const candidates = request
      ? requestAlternatives(request, data.agenda.appointments)
      : (seed<Incident[]>(incidentsJson).find((item) => item.id === incident.id)?.alternatives ?? [])
    incident.base_agenda_version = data.agenda.agenda_version
    incident.calculated = null
    incident.alternatives = candidates
      .map((alternative) => ({
        ...alternative,
        changes: alternative.changes.map((change) => {
          const { start, end, resource_ids } = appointmentOf(change)
          return { ...change, before: { start, end, resource_ids: [...resource_ids] } }
        }),
      }))
      .filter(fitsInAgenda)
    if (request) {
      // Sense alternatives també es pot decidir: rebutjar-la, anul·lar la visita o moure-la a mà.
      incident.status = 'pending_decision'
      incident.action = incident.alternatives.length > 0 ? 'choose_alternative' : 'find_options'
      return
    }
    const lostAll = candidates.length > 0 && incident.alternatives.length === 0
    incident.status = incident.cause || lostAll ? 'no_solution' : 'pending_decision'
  }

  const buildReplanRequest = (target: Incident): ReplanRequest => {
    const affectedIds = new Set(target.affected_appointments)
    const liveAppointments = data.agenda.appointments.filter(isLive)
    const move = liveAppointments
      .filter((item) => affectedIds.has(item.id))
      .map(({ participant_id, visit_id, activity_id }) => ({ participant_id, visit_id, activity_id }))

    const req: ReplanRequest = {
      now: sessions[0]!.now,
      appointments: liveAppointments.map(
        ({ participant_id, visit_id, activity_id, start, end, resource_ids, status }) => ({
          participant_id,
          visit_id,
          activity_id,
          start,
          end,
          resource_ids: [...resource_ids],
          status,
        }),
      ),
      blocks: data.agenda.blocks.map(({ resource_id, start, end }) => ({ resource_id, start, end })),
      move,
      avoid_days: target.request?.kind === 'change_day' ? [target.request.visit_date] : [],
      weekdays: target.request?.preferences?.weekdays ? [...target.request.preferences.weekdays] : [],
      part: target.request?.preferences?.part ?? 'any',
      limit: 3,
    }

    if (target.scenario === 'E05') {
      req.availability = { participant_id: 'P003', weekdays: [2, 5], from: '08:00', to: '12:00' }
      req.move = []
    }
    return req
  }

  /** `keepPrepared`: si el motor no hi troba res, es queden les alternatives preparades. */
  const startLiveCalculation = (target: Incident, keepPrepared = false) => {
    if (!planner) return
    const startedAt = Date.now()
    calculationSeq += 1
    const runId = calculationSeq
    activeCalculation.set(target.id, runId)
    const dataSnapshot = data
    const version = data.agenda.agenda_version
    const snapshotAppointments = structuredClone(data.agenda.appointments)
    const initialParticipants = [...target.affected_participants]
    const payload = buildReplanRequest(target)

    void planner
      .replan(payload)
      .then((response) => {
        if (data !== dataSnapshot || activeCalculation.get(target.id) !== runId) return
        const live = data.incidents.find((item) => item.id === target.id)
        if (!live || isClosed(live)) {
          activeCalculation.delete(target.id)
          return
        }
        if (data.agenda.agenda_version !== version) {
          startLiveCalculation(live, keepPrepared)
          return
        }
        activeCalculation.delete(live.id)
        const nonEmpty = response.options.filter((opt) => opt.changes.length > 0)
        const mapped =
          response.status === 'ok'
            ? toAlternatives(nonEmpty, snapshotAppointments, sessions[0]!.now, initialParticipants, data.agenda)
            : []
        if (keepPrepared && mapped.length === 0) return
        live.base_agenda_version = version
        live.alternatives = mapped
        live.calculated = { ms: Date.now() - startedAt }
        if (mapped.length > 0) {
          live.status = 'pending_decision'
          live.action = 'choose_alternative'
        } else if (live.request) {
          live.status = 'pending_decision'
          live.action = 'find_options'
        } else {
          live.status = 'no_solution'
          live.action = live.cause ? 'review_cause' : 'find_options'
          if (!live.cause && response.reasons.length > 0) {
            const rules = [...new Set(response.reasons.flatMap((item) => item.rules))]
            if (rules.length > 0 && !live.detail.includes('Sense encaix automàtic')) {
              live.detail = `${live.detail} Sense encaix automàtic (${rules.join(', ')}).`
            }
          }
        }
        touch()
      })
      .catch((error: unknown) => {
        console.error('[motor] Error en calcular alternatives; es fan servir les preparades.', error)
        if (data !== dataSnapshot || activeCalculation.get(target.id) !== runId) return
        activeCalculation.delete(target.id)
        const live = data.incidents.find((item) => item.id === target.id)
        if (!live || isClosed(live) || keepPrepared) return
        finishCalculation(live)
        touch()
      })
  }

  /** En arrencar i en restablir: els imprevistos oberts amb alternatives es calculen de debò amb el motor. */
  const warmUp = () => {
    warm = true
    for (const incident of data.incidents) {
      if (!incident.request && incident.status === 'pending_decision' && incident.alternatives.length > 0) {
        startLiveCalculation(incident, true)
      }
    }
  }

  const findIncident = (id: string): Incident => {
    const incident = data.incidents.find((item) => item.id === id)
    if (!incident) throw notFound(`No existeix l’imprevist ${id}.`)
    const ready = readyAt.get(id)
    if (incident.status === 'calculating' && ready !== undefined && clock() >= ready) {
      readyAt.delete(id)
      finishCalculation(incident)
    }
    return incident
  }

  const assertOpen = (incident: Incident) => {
    if (!isClosed(incident)) return
    const who = incident.decision ? ` per ${incident.decision.by}` : ''
    throw new MockApiError(409, 'already_decided', `Aquest imprevist ja està decidit${who}.`)
  }

  const incidentSummary = (incident: Incident): IncidentSummary => ({
    id: incident.id,
    type: incident.type,
    status: incident.status,
    urgency: incident.urgency,
    title: incident.title,
    detail: incident.detail,
    created_at: incident.created_at,
    scenario: incident.scenario,
    affected_participants: incident.affected_participants,
    affected_appointments: incident.affected_appointments,
    action: incident.action,
    reminder: incident.reminder,
  })

  const incidents = (): IncidentSummary[] => {
    authorize('view:incidents')
    return structuredClone(
      data.incidents
        .map((item) => findIncident(item.id))
        .filter((item) => !isClosed(item))
        .sort(
          (a, b) =>
            URGENCY_ORDER.indexOf(a.urgency) - URGENCY_ORDER.indexOf(b.urgency) ||
            b.created_at.localeCompare(a.created_at),
        )
        .map(incidentSummary),
    )
  }

  const incident = (id: string): Incident => {
    authorize('view:incidents')
    return structuredClone(findIncident(id))
  }

  /** Si s'anul·len totes les cites d'una petició, ja no queda res per decidir. */
  const closeCancelledRequests = (appointmentId: string, reason: string) => {
    for (const target of data.incidents) {
      if (target.type !== 'participant_request' || isClosed(target)) continue
      if (!target.affected_appointments.includes(appointmentId)) continue
      if (target.affected_appointments.some((id) => isLive(findAppointment(id)))) continue
      target.status = 'resolved'
      target.decision = { by: userName(), at: now(), alternative_id: null, reason }
      if (target.request) target.request.status = 'cancelled'
      settleAudit(target.id, 'pending', 'approved')
      dropRisk(target)
    }
  }

  const dropRisk = (incident: Incident) => {
    data.capacity.risks = data.capacity.risks.filter((risk) => risk.incident_id !== incident.id)
    clearRisk(incident.affected_appointments)
  }

  /**
   * Després de moure cites: avisa els participants i tanca les peticions que ja tenen totes les cites mogudes.
   * `before` són les cites tal com eren.
   */
  const settleMoves = (before: readonly Appointment[], reason: string) => {
    for (const { id, start } of before) portal.notifyMoved(start, findAppointment(id))
    const moved = new Set(before.map((item) => item.id))
    for (const target of data.incidents) {
      const { affected_appointments: affected } = target
      if (target.type !== 'participant_request' || isClosed(target) || !affected.some((id) => moved.has(id))) continue
      const appointments = affected.map(findAppointment)
      if (appointments.some((item) => item.change_requested)) continue
      target.status = 'resolved'
      target.decision = { by: userName(), at: now(), alternative_id: null, reason }
      if (target.request) {
        target.request.status = 'moved'
        target.request.new_date = appointments.map((item) => dayOf(item.start)).sort()[0]!
      }
      settleAudit(target.id, 'pending', 'approved')
      dropRisk(target)
    }
  }

  const approve = (id: string, body: DecisionRequest): Incident => {
    authorize('incident:decide')
    const target = findIncident(id)
    assertOpen(target)
    const reason = requireReason(body.reason)
    if (target.status === 'calculating') throw invalid('Encara s’estan calculant les alternatives.')

    const version = data.agenda.agenda_version
    if (target.status === 'expired' || body.agenda_version !== version || target.base_agenda_version !== version) {
      target.status = 'expired'
      throw new MockApiError(
        409,
        'agenda_changed',
        'L’agenda ha canviat des que es van calcular les alternatives.',
        version,
      )
    }
    const alternative = target.alternatives.find((item) => item.id === body.alternative_id)
    if (!alternative) throw invalid('Cal triar una de les alternatives.')

    const before = structuredClone(alternative.changes.map(appointmentOf))
    for (const change of alternative.changes) {
      place(appointmentOf(change).id, change.after.start, change.after.end, change.after.resource_ids)
    }
    data.agenda.agenda_version += 1
    settleMoves(before, reason)
    target.status = 'resolved'
    target.decision = { by: userName(), at: now(), alternative_id: alternative.id, reason }
    refreshParticipants()

    settleAudit(target.id, 'pending', 'approved')
    const participants = [...new Set(alternative.changes.map((change) => change.participant_id))]
    const describe = (moment: 'before' | 'after') =>
      alternative.changes.map((change) => `${change.participant_id}: ${formatDayTime(change[moment].start)}`).join('\n')
    log({
      action: 'alternative_approved',
      title: `Alternativa aprovada: ${target.title}`,
      detail: alternative.summary,
      affects: participants,
      before: describe('before'),
      after: describe('after'),
      reason,
      impact: `${alternative.changes.length} cites mogudes: ${formatList(participants)}.`,
      validation: 'approved',
      incident_id: target.id,
    })
    return structuredClone(target)
  }

  /** Els forats que ocupen aquestes cites deixen d'estar en risc. */
  const clearRisk = (appointmentIds: string[]) => {
    const appointments = data.agenda.appointments.filter((item) => appointmentIds.includes(item.id))
    for (const used of data.capacity.resources.flatMap((item) => item.weeks).flatMap((week) => week.used)) {
      const match = appointments.some(
        (item) => item.participant_id === used.participant_id && item.activity_id === used.activity_id,
      )
      if (match) used.at_risk = false
    }
  }

  const reject = (id: string, body: RejectRequest): Incident => {
    authorize('incident:decide')
    const target = findIncident(id)
    assertOpen(target)
    const reason = requireReason(body.reason)
    readyAt.delete(target.id)
    activeCalculation.delete(target.id)
    target.status = 'rejected'
    target.decision = { by: userName(), at: now(), alternative_id: null, reason }
    settleAudit(target.id, 'pending', 'rejected')
    if (target.type === 'participant_request') {
      // La petició queda contestada: les cites segueixen on eren.
      for (const appointmentId of target.affected_appointments) {
        updateAppointment(appointmentId, (appointment) => {
          appointment.change_requested = false
          // Havia dit que no li anava bé: no es pot donar per confirmada.
          appointment.participant_confirmed = null
        })
      }
      refreshParticipants()
      dropRisk(target)
      if (target.request) {
        target.request.status = 'rejected'
        target.request.answer = reason
        const [participantId] = target.affected_participants
        portal.notify(participantId!, { kind: 'request_rejected', visit_date: target.request.visit_date, detail: reason })
      }
    }
    log({
      action: 'alternatives_rejected',
      title: `Proposta rebutjada: ${target.title}`,
      detail: 'L’agenda no ha canviat',
      affects: [...target.affected_participants],
      reason,
      validation: 'rejected',
      incident_id: target.id,
    })
    return structuredClone(target)
  }

  /** La petició del participant obre un imprevist. No mou res: només marca les cites. */
  const openRequest = (participantId: string, request: PortalRequest, appointments: Appointment[]): Incident => {
    for (const { id } of appointments) {
      updateAppointment(id, (appointment) => {
        appointment.change_requested = true
      })
    }
    refreshParticipants()
    sequence += 1
    const target: Incident = {
      id: `INC-N${sequence}`,
      type: 'participant_request',
      status: 'pending_decision',
      urgency: 'pending_validation',
      ...describeRequest(participantId, request),
      created_at: request.created_at,
      scenario: null,
      affected_participants: [participantId],
      affected_appointments: appointments.map((item) => item.id),
      action: 'find_options',
      base_agenda_version: data.agenda.agenda_version,
      alternatives: [],
      cause: null,
      suggested_actions: [{
        kind: 'ask_participant',
        applicable: true,
        title: `Contactar amb ${participantId}`,
        detail: 'Preguntar-li quins altres dies li van bé.',
      }],
      taken_actions: [],
      reminder: null,
      decision: null,
      request: { ...request },
    }
    if (planner && request.kind !== 'cancel') {
      target.status = 'calculating'
      data.incidents.push(target)
      startLiveCalculation(target)
      return target
    }
    finishCalculation(target)
    data.incidents.push(target)
    return target
  }

  /** Les cites s'anul·len: deixen lliure el seu lloc, també a la capacitat, i les proves queden per programar. */
  const unschedule = (cancelled: readonly Appointment[], reason: string) => {
    for (const item of cancelled) releaseSlots(findAppointment(item.id))
    for (const week of data.capacity.resources.flatMap((item) => item.weeks)) {
      week.used = week.used.filter(
        (used) =>
          !cancelled.some(
            (item) =>
              item.participant_id === used.participant_id && item.activity_id === used.activity_id &&
              startOfWeek(item.start) === week.week_start,
          ),
      )
    }
    for (const { id, participant_id, visit_id } of cancelled) {
      updateAppointment(id, (appointment) => {
        appointment.status = 'cancelled'
        appointment.cancelled = { by: userName(), at: now(), reason }
        appointment.change_requested = false
        appointment.participant_confirmed = null
        appointment.conflict = null
      })
      const { appointments, visits } = findParticipant(participant_id)
      const visit = visits.find((item) => item.visit_id === visit_id)
      if (visit) visit.status = appointments.some((item) => item.visit_id === visit_id && isLive(item)) ? 'partial' : 'pending'
    }
  }

  /** Les cites de la petició s'anul·len i les proves queden per programar. */
  const confirmCancellation = (id: string, body: RejectRequest): Incident => {
    authorize('incident:decide')
    const target = findIncident(id)
    assertOpen(target)
    const reason = requireReason(body.reason)
    const { request } = target
    if (request?.kind !== 'cancel') throw invalid('El participant no ha demanat anul·lar aquesta visita.')

    const cancelled = target.affected_appointments.map(findAppointment).filter(isFuture)
    unschedule(cancelled, reason)
    // El risc no desapareix: la prova s'ha de tornar a programar abans de la data límit.
    for (const risk of data.capacity.risks) {
      if (risk.incident_id !== target.id) continue
      risk.incident_id = null
      risk.actions = []
      risk.detail = `La prova ha quedat per programar, i el límit és el ${formatDayMonth(risk.deadline)}.`
    }
    const [participantId] = target.affected_participants
    const { appointments } = findParticipant(participantId!)
    data.agenda.agenda_version += 1
    refreshParticipants()

    target.status = 'resolved'
    target.decision = { by: userName(), at: now(), alternative_id: null, reason }
    request.status = 'cancelled'
    settleAudit(target.id, 'pending', 'approved')
    // Si només s'ha anul·lat una prova i en queden d'altres aquell dia, hi ha d'anar igualment.
    const stays = appointments.some((item) => isLive(item) && dayOf(item.start) === request.visit_date)
    portal.notify(participantId!, {
      kind: 'cancelled', visit_date: request.visit_date, detail: stays ? request.appointment_name : null,
    })
    log({
      action: 'visit_cancelled',
      title: `Visita ${formatOfDay(request.visit_date)} anul·lada`,
      detail: target.title,
      affects: [participantId!],
      reason,
      impact: `${cancelled.length} proves queden per programar.`,
      validation: 'approved',
      incident_id: target.id,
    })
    return structuredClone(target)
  }

  const recalculate = (id: string): Incident => {
    authorize('incident:decide')
    const target = findIncident(id)
    assertOpen(target)
    target.status = 'calculating'
    if (planner) {
      readyAt.delete(id)
      startLiveCalculation(target)
    } else {
      readyAt.set(id, clock() + CALCULATING_MS)
    }
    return structuredClone(target)
  }

  const remind = (id: string): IncidentSummary => {
    authorize('incident:remind')
    const target = findIncident(id)
    assertOpen(target)
    if (target.action !== 'send_reminder') throw invalid('Aquest imprevist no admet recordatoris.')
    target.reminder = { by: userName(), at: now() }
    log({ action: 'reminder_sent', title: 'Recordatori enviat', detail: target.title, incident_id: target.id })
    return structuredClone(incidentSummary(target))
  }

  /** Deixa constància que algú ha començat una acció. La web no contacta amb ningú. */
  const takeAction = (id: string, body: ActionRequest): Incident => {
    authorize('incident:decide')
    const target = findIncident(id)
    assertOpen(target)
    const suggestion = target.suggested_actions.find((item) => item.kind === body.kind)
    if (!suggestion?.applicable) throw invalid('Aquesta acció no serveix per a aquest imprevist.')
    const note = body.note?.trim() || null
    const taken = { kind: body.kind, by: userName(), at: now(), note }
    if (target.request) target.request.status = 'in_review'
    target.taken_actions = [...target.taken_actions.filter((item) => item.kind !== body.kind), taken]
    log({
      action: 'action_taken',
      title: suggestion.title,
      detail: target.title,
      affects: [...target.affected_participants],
      reason: note,
      incident_id: target.id,
    })
    return structuredClone(target)
  }

  /** Les entrades que esperaven aquesta decisió deixen d'estar pendents. El contingut no canvia. */
  const settleAudit = (incidentId: string, from: AuditEntry['validation'], to: AuditEntry['validation']) => {
    for (const entry of data.audit) {
      if (entry.incident_id === incidentId && entry.validation === from) entry.validation = to
    }
  }

  // ---------- Agenda ----------

  /** R04 i R05: la validació d'elegibilitat (A08) espera aquests informes de la mateixa visita. */
  const neededBy = (appointment: Appointment): Appointment['needed_by'] => {
    const reports = appointment.visit_id === 'S' ? ['A03', 'A05', 'A06'] : ['A05']
    if (appointment.result.status !== 'pending' || !reports.includes(appointment.activity_id)) return null
    const next = data.agenda.appointments.find(
      (item) =>
        isLive(item) &&
        item.activity_id === 'A08' &&
        item.participant_id === appointment.participant_id &&
        item.visit_id === appointment.visit_id,
    )
    return next ? { activity_id: next.activity_id, start: next.start } : null
  }

  const agenda = (query: { from?: string; to?: string; study_id?: string } = {}): AgendaResponse => {
    authorize('view:agenda')
    const from = query.from ?? data.agenda.from
    const to = query.to ?? data.agenda.to
    const inRange = (item: { start: string; end: string }) => dayOf(item.start) <= to && dayOf(item.end) >= from
    return structuredClone({
      ...data.agenda,
      from,
      to,
      slots: data.agenda.slots.filter(inRange),
      blocks: data.agenda.blocks.filter(inRange),
      appointments: data.agenda.appointments.filter(
        (item) => inRange(item) && (!query.study_id || item.study_id === query.study_id),
      ).map((item) => ({ ...item, needed_by: neededBy(item) })),
    })
  }

  const checkMove = (body: MoveRequest): MoveCheck => {
    authorize('appointment:move')
    const version = data.agenda.agenda_version
    if (body.agenda_version !== version) {
      throw new MockApiError(409, 'agenda_changed', 'L’agenda ha canviat mentre preparaves el moviment.', version)
    }
    const appointment = findAppointment(body.appointment_id)
    if (!isFuture(appointment)) throw invalid('Aquesta cita ja ha començat o està tancada i no es pot moure.')
    if (!body.resource_ids?.length) throw invalid('Cal indicar almenys un recurs.')
    const end = addMinutes(body.start, minutesBetween(appointment.start, appointment.end))
    const { messages, affected } = placementProblems(
      { ...appointment, start: body.start, end, resource_ids: body.resource_ids },
      new Set([appointment.id]),
    )
    const checks: RuleCheck[] =
      messages.length === 0
        ? [{ rule: 'R07', ok: true, message: null }]
        : messages.map((message) => ({ rule: 'R07', ok: false, message }))
    return {
      allowed: messages.length === 0,
      checks,
      affected_participants: [...new Set([appointment.participant_id, ...affected])],
    }
  }

  /** L'agenda d'ara i la que quedaria amb el canvi, tal com les demana el motor. */
  const validationOf = (
    change: (live: readonly Appointment[]) => Appointment[],
  ): { current: ValidateRequest; proposed: ValidateRequest } => {
    const blocks = data.agenda.blocks.map(({ resource_id, start, end: blockEnd }) => ({
      resource_id,
      start,
      end: blockEnd,
    }))
    const live = data.agenda.appointments.filter(isLive)
    const toInput = (item: Appointment) => ({
      participant_id: item.participant_id,
      visit_id: item.visit_id,
      activity_id: item.activity_id,
      start: item.start,
      end: item.end,
      resource_ids: [...item.resource_ids],
      status: item.status,
    })
    const nowValue = sessions[0]!.now
    return {
      current: { now: nowValue, appointments: live.map(toInput), blocks },
      proposed: { now: nowValue, appointments: change(live).map(toInput), blocks },
    }
  }

  /** Prepara l'agenda actual i la proposta per validar un moviment manual contra el motor (R01-R12). */
  const buildMoveValidation = (body: MoveRequest) => {
    const appointment = findAppointment(body.appointment_id)
    const end = addMinutes(body.start, minutesBetween(appointment.start, appointment.end))
    return validationOf((live) =>
      live.map((item) =>
        item.id === appointment.id ? { ...item, start: body.start, end, resource_ids: [...body.resource_ids] } : item,
      ),
    )
  }

  const move = (body: MoveRequest & { reason: string }): AgendaResponse => {
    const check = checkMove(body)
    const reason = requireReason(body.reason)
    if (!check.allowed) throw invalid(check.checks[0]?.message ?? 'La cita no hi cap.')
    const before = structuredClone(findAppointment(body.appointment_id))
    const end = addMinutes(body.start, minutesBetween(before.start, before.end))
    place(before.id, body.start, end, body.resource_ids)
    data.agenda.agenda_version += 1
    settleMoves([before], reason)
    refreshParticipants()
    const describe = (start: ISODateTime, until: ISODateTime) =>
      `${formatDayLong(start)}, de ${formatTimeRange(start, until)}`
    log({
      action: 'appointment_moved',
      title: `Cita de ${before.participant_id} moguda a mà`,
      detail: `Ara és ${describe(body.start, end)}`,
      affects: [before.participant_id],
      before: describe(before.start, before.end),
      after: describe(body.start, end),
      reason,
      validation: 'approved',
      incident_id: before.conflict?.incident_id ?? null,
    })
    return agenda()
  }

  /** La cita nova, si l'estudi la preveu i hi cap. Encara no s'ha desat. */
  const draftAppointment = (body: CreateAppointmentRequest): Appointment => {
    authorize('appointment:move')
    requireReason(body.reason)
    const study = data.studies.find((item) => item.id === body.study_id)
    const activity = study?.activities.find((item) => item.id === body.activity_id)
    if (!study || !activity) throw invalid('Cal triar una prova de l’estudi.')
    const participant = findParticipant(body.participant_id)
    if (participant.study_id !== study.id) throw invalid('Aquest pacient no participa en aquest estudi.')
    const visit = study.visits.find((item) => item.id === body.visit_id)
    if (!visit) throw invalid('Cal triar una visita de l’estudi.')
    if (!['X', 'O'].includes(study.soa[activity.id]?.[visit.id] ?? '-')) {
      throw invalid(`El protocol no preveu ${activity.short_name} a la visita ${visit.name}.`)
    }
    const booked = participant.appointments.find(
      (item) => isLive(item) && item.visit_id === visit.id && item.activity_id === activity.id,
    )
    if (booked) throw invalid(`Aquesta prova ja té cita el ${formatDayLong(booked.start)}. Es pot moure des de l’agenda.`)
    if (!body.resource_ids?.length) throw invalid('Cal indicar almenys un recurs.')
    if (!(body.start > now())) throw invalid('Aquesta hora ja ha passat.')
    const id = `${body.participant_id}-${body.visit_id}-${body.activity_id}-N${sequence + 1}`
    const end = addMinutes(body.start, activity.duration_min)
    const { messages } = placementProblems(
      { id, participant_id: body.participant_id, start: body.start, end, resource_ids: body.resource_ids },
      new Set(),
    )
    if (messages.length > 0) throw invalid(messages[0]!)
    return {
      id, study_id: body.study_id, participant_id: body.participant_id, visit_id: body.visit_id,
      activity_id: body.activity_id, start: body.start, end, resource_ids: [...body.resource_ids],
      status: 'scheduled', validated: null, conflict: null, change_requested: false,
      result: { status: 'none', expected_at: null }, modality: body.modality, cancelled: null,
    }
  }

  /** Prepara l'agenda d'ara i la que quedaria amb la cita nova, per validar-les amb el motor (R01-R12). */
  const buildCreateValidation = (body: CreateAppointmentRequest) => validationOf((live) => [...live, draftAppointment(body)])

  /** Cita nova en un espai lliure. Es comprova igual que un moviment. */
  const create = (body: CreateAppointmentRequest): AgendaResponse => {
    const appointment = draftAppointment(body)
    const reason = requireReason(body.reason)
    const { end } = appointment
    const study = data.studies.find((item) => item.id === body.study_id)!
    const activity = study.activities.find((item) => item.id === body.activity_id)!
    const participant = findParticipant(body.participant_id)
    sequence += 1
    data.agenda.appointments.push(appointment)
    participant.appointments.push(structuredClone(appointment))
    const visit = participant.visits.find((item) => item.visit_id === body.visit_id)
    const missing = Object.entries(study.soa).some(
      ([activityId, row]) =>
        row[body.visit_id] === 'X' &&
        !participant.appointments.some(
          (item) => isLive(item) && item.visit_id === body.visit_id && item.activity_id === activityId,
        ),
    )
    if (visit) {
      const started = participant.appointments.some((item) => item.visit_id === body.visit_id && isLive(item) && !isFuture(item))
      visit.status = missing ? 'partial' : started ? 'in_progress' : 'scheduled'
    }
    data.agenda.agenda_version += 1
    refreshParticipants()
    log({
      action: 'appointment_moved',
      title: `Cita nova per a ${body.participant_id}`,
      detail: `${activity.name}, ${formatDayLong(body.start)}, de ${formatTimeRange(body.start, end)} (${body.modality === 'telefonica' ? 'telefònica' : 'presencial'})`,
      affects: [body.participant_id],
      after: formatDayLong(body.start),
      reason,
      validation: 'approved',
    })
    return agenda()
  }

  /** Anul·la una cita: el lloc queda lliure, el pacient rep l'avís i surt com a anul·lació per revisar. */
  const cancel = (body: { appointment_id: string; reason: string }): AgendaResponse => {
    authorize('appointment:move')
    const reason = requireReason(body.reason)
    const appointment = findAppointment(body.appointment_id)
    if (!isFuture(appointment)) throw invalid('Aquesta cita ja no es pot anul·lar.')
    unschedule([appointment], reason)
    data.agenda.agenda_version += 1
    refreshParticipants()
    const stays = findParticipant(appointment.participant_id).appointments.some(
      (item) => isLive(item) && dayOf(item.start) === dayOf(appointment.start),
    )
    portal.notifyCancelled(appointment, stays)
    closeCancelledRequests(appointment.id, reason)
    log({
      action: 'appointment_moved',
      title: `Cita de ${appointment.participant_id} anul·lada`,
      detail: `${formatDayLong(appointment.start)}, de ${formatTimeRange(appointment.start, appointment.end)}`,
      affects: [appointment.participant_id],
      before: formatDayLong(appointment.start),
      reason,
      validation: 'approved',
    })
    return agenda()
  }

  // ---------- Participants ----------

  const participantSummary = (participant: Participant): ParticipantSummary => ({
    id: participant.id,
    study_id: participant.study_id,
    protocol_version: participant.protocol_version,
    phase: participant.phase,
    progress: participant.progress,
    next_appointment: participant.next_appointment,
    situation: participant.situation,
    reviewed: participant.reviewed,
  })

  const findParticipant = (id: string): Participant => {
    const found = data.participants.find((item) => item.id === id)
    if (!found) throw notFound(`No existeix el participant ${id}.`)
    return found
  }

  /** Un professional només veu els pacients amb qui té alguna cita per fer. */
  const isOwnPatient = (item: Participant): boolean => {
    const { role, resource_id } = baseSession().user
    return role !== 'professional' || !resource_id ||
      item.appointments.some(
        (appointment) => isLive(appointment) && appointment.status !== 'done' && appointment.resource_ids.includes(resource_id),
      )
  }

  const participants = (query: { study_id?: string; phase?: string } = {}): ParticipantSummary[] => {
    authorize('view:participants')
    return structuredClone(
      data.participants
        .filter(isOwnPatient)
        .filter((item) => !query.study_id || item.study_id === query.study_id)
        .filter((item) => !query.phase || item.phase === query.phase)
        .map(participantSummary),
    )
  }

  const participant = (id: string): Participant => {
    authorize('view:participants')
    const found = findParticipant(id)
    if (!isOwnPatient(found)) throw new MockApiError(403, 'forbidden', 'Aquest pacient no és del teu dia a dia.')
    return structuredClone({
      ...found,
      appointments: found.appointments.map((item) => ({ ...item, needed_by: neededBy(item) })),
    })
  }

  const reviewParticipant = (id: string): ParticipantSummary => {
    authorize('participant:review')
    const target = findParticipant(id)
    target.reviewed = { by: userName(), at: now() }
    log({ action: 'participant_reviewed', title: 'Participant revisat', detail: 'Sense canvis', affects: [id] })
    return structuredClone(participantSummary(target))
  }

  // ---------- Capacitat i disponibilitat ----------

  /** Forats on hi cap una prova sencera amb el marge, descomptant les franges tancades. */
  const countSlots = (resourceId: string, weekStart: string, needed: number): number => {
    const weekEnd = addDays(weekStart, 7)
    const ranges: { start: string; end: string }[] = []
    for (const { start, end, status, resource_id } of data.agenda.slots) {
      if (resource_id !== resourceId || status === 'BUSY' || start < weekStart || start >= weekEnd) continue
      const last = ranges.at(-1)
      if (last && start === last.end) last.end = end
      else ranges.push({ start, end })
    }
    const open = data.agenda.blocks
      .filter((block) => block.resource_id === resourceId)
      .reduce(
        (free, block) =>
          free.flatMap((range) =>
            overlaps(range.start, range.end, block.start, block.end)
              ? [{ start: range.start, end: block.start }, { start: block.end, end: range.end }]
              : [range],
          ),
        ranges,
      )
    return open
      .filter((range) => range.start < range.end)
      .reduce((total, range) => total + Math.floor(minutesBetween(range.start, range.end) / needed), 0)
  }

  const capacity = (query: { from?: string; weeks?: number } = {}): CapacityResponse => {
    authorize('view:capacity')
    const firstWeek = query.from ? startOfWeek(query.from) : ''
    return structuredClone({
      ...data.capacity,
      resources: data.capacity.resources.map((resource) => ({
        ...resource,
        weeks: resource.weeks
          .filter((week) => week.week_start >= firstWeek)
          .slice(0, query.weeks)
          .map((week) => ({
            ...week,
            total_slots: countSlots(resource.resource_id, week.week_start, SLOT_MINUTES[resource.resource_id]!),
          })),
      })),
    })
  }

  const availabilitySections = (): SectionAvailability[] => {
    authorize('view:capacity')
    const { user } = baseSession()
    return data.sections.map((section) => ({
      ...section,
      can_edit: can(user, 'availability:edit', { group: section.group }),
    }))
  }

  const checkBlock = (body: BlockRequest) => {
    const resource = data.agenda.resources.find((item) => item.id === body.resource_id)
    if (!resource) throw notFound(`No existeix el recurs ${body.resource_id}.`)
    authorize('availability:edit', { group: resource.group })
    if (!(body.start < body.end)) throw invalid('L’hora final ha de ser posterior a la inicial.')
    if (body.end <= now()) throw invalid('Aquesta franja ja ha passat.')
    const affected = data.agenda.appointments.filter(
      (item) =>
        isFuture(item) &&
        item.resource_ids.includes(resource.id) &&
        overlaps(body.start, body.end, item.start, item.end),
    )
    return { resource, affected }
  }

  const previewBlock = (body: BlockRequest): BlockPreview => ({ affected: structuredClone(checkBlock(body).affected) })

  /** Tancar una franja no mou cap cita: si n'hi ha d'afectades, obre un imprevist. */
  const createBlock = (body: BlockRequest): Block => {
    const { resource, affected } = checkBlock(body)
    const reason = requireReason(body.reason)
    sequence += 1
    const when = `${formatDayLong(body.start)}, de ${formatTimeRange(body.start, body.end)}`
    const people = [...new Set(affected.map((item) => item.participant_id))]
    const incidentId = affected.length > 0 ? `INC-N${sequence}` : null
    const block: Block = {
      id: `BLK-N${sequence}`,
      resource_id: resource.id,
      start: body.start,
      end: body.end,
      reason,
      incident_id: incidentId,
    }
    data.agenda.blocks.push(block)
    data.agenda.agenda_version += 1

    if (incidentId) {
      for (const { id } of affected) {
        updateAppointment(id, (appointment) => {
          appointment.conflict = {
            rule: 'R07',
            message: `${resource.name} no està disponible a l’hora prevista.`,
            incident_id: incidentId,
          }
        })
      }
      const newIncident: Incident = {
        id: incidentId,
        type: 'resource_block',
        status: planner ? 'calculating' : 'pending_decision',
        urgency: 'critical',
        title: `${resource.name}: franja tancada ${when}`,
        detail: planner
          ? `Participants afectats: ${formatList(people)}.`
          : `Participants afectats: ${formatList(people)}. La demo no pot calcular alternatives per a aquest cas.`,
        created_at: now(),
        scenario: null,
        affected_participants: people,
        affected_appointments: affected.map((item) => item.id),
        action: 'find_options',
        base_agenda_version: data.agenda.agenda_version,
        alternatives: [],
        cause: null,
        suggested_actions: [],
        taken_actions: [],
        reminder: null,
        decision: null,
      }
      data.incidents.push(newIncident)
      refreshParticipants()
      if (planner) startLiveCalculation(newIncident)
    }
    const section = data.sections.find((item) => item.group === resource.group)
    if (section) section.updated_at = now()
    log({
      action: 'resource_blocked',
      title: `${resource.name}: franja tancada ${when}`,
      detail: `Motiu: ${reason}`,
      affects: affected.map((item) => item.id),
      reason,
      impact: affected.length > 0 ? `Cites en conflicte de ${formatList(people)}.` : 'Cap cita afectada.',
      validation: affected.length > 0 ? 'pending' : 'not_needed',
      incident_id: incidentId,
    })
    return structuredClone(block)
  }

  // ---------- El meu dia ----------

  const myDay = (date?: string): MyDay => {
    authorize('view:my_day')
    const day = date ?? dayOf(now())
    if (day === data.myDay.date) return structuredClone(data.myDay)
    const resourceId = baseSession().user.resource_id ?? data.myDay.resource_id
    const mine = data.agenda.appointments.filter((item) => isLive(item) && item.resource_ids.includes(resourceId))
    return structuredClone({
      date: day,
      resource_id: resourceId,
      today: mine.filter((item) => dayOf(item.start) === day),
      upcoming: mine.filter((item) => dayOf(item.start) === addDays(day, 1)),
      circuit: [],
      form: null,
    })
  }

  const findForm = (id: string): VisitForm => {
    authorize('visit:validate')
    const form = data.myDay.form
    if (!form || form.id !== id) throw notFound(`No existeix la plantilla ${id}.`)
    if (form.status === 'validated') throw new MockApiError(409, 'already_decided', 'Aquesta visita ja està validada.')
    return form
  }

  const missingIn = (form: VisitForm): string[] => [
    ...form.fields
      .filter((field) => field.kind === 'text' && field.required && !form.values[field.id]?.trim())
      .map((field) => field.id),
    ...form.adverse_events
      .filter((event) => event.previous_status === 'active' && event.current_status === null)
      .map((event) => event.record_id),
  ]

  const saveForm = (id: string, body: Partial<VisitForm>): VisitForm => {
    const form = findForm(id)
    // Només el contingut: ni l'estat ni `missing` els decideix la web.
    if (body.values) form.values = { ...form.values, ...body.values }
    if (body.adverse_events) {
      // Només l'estat: un desat fet abans d'afegir un esdeveniment no el pot esborrar.
      const sent = new Map(body.adverse_events.map((event) => [event.record_id, event.current_status]))
      for (const event of form.adverse_events) event.current_status = sent.get(event.record_id) ?? event.current_status
    }
    if (body.medication) form.medication = body.medication
    form.saved_at = now()
    form.missing = missingIn(form)
    return structuredClone(form)
  }

  const addAdverseEvent = (id: string, text: string): VisitForm => {
    const form = findForm(id)
    if (!text?.trim()) throw invalid('Cal descriure l’esdeveniment.')
    const last = Math.max(0, ...form.adverse_events.map((event) => Number(event.record_id.slice(2))))
    form.adverse_events.push({
      record_id: `AE${String(last + 1).padStart(2, '0')}`,
      text: text.trim(),
      previous_status: null,
      current_status: 'active',
    })
    form.saved_at = now()
    return structuredClone(form)
  }

  /** En validar, els esdeveniments passen al registre clínic del participant. */
  const recordAdverseEvents = (form: VisitForm) => {
    const { clinical_records: records } = findParticipant(form.participant_id)
    for (const event of form.adverse_events) {
      if (event.current_status === null) continue
      const status = event.current_status === 'resolved' ? 'closed' : 'active'
      const known = records.find((record) => record.id === event.record_id)
      if (known) known.status = status
      else records.push({ id: event.record_id, type: 'AE', visit_id: form.visit_id, text: event.text, status })
    }
  }

  const validateForm = (id: string): VisitForm => {
    const form = findForm(id)
    if (form.missing.length > 0) throw invalid(`Falta revisar: ${formatList(form.missing)}.`)
    form.status = 'validated'
    recordAdverseEvents(form)
    updateAppointment(form.appointment_id, (appointment) => {
      appointment.status = 'done'
      appointment.validated = { by: userName(), at: now() }
    })
    log({
      action: 'activity_validated',
      title: 'Visita validada',
      detail: `Plantilla de ${form.participant_id}`,
      affects: [form.participant_id],
      validation: 'approved',
    })
    return structuredClone(form)
  }

  // ---------- Estudis ----------

  const studySummary = (study: Study): StudySummary => ({
    id: study.id,
    name: study.name,
    version: study.version,
    status: study.status,
    participants: study.participants,
    period: study.period,
    example: study.example,
  })

  const studies = (): StudySummary[] => {
    baseSession()
    return structuredClone(data.studies.map(studySummary))
  }

  const study = (id: string): Study => {
    baseSession()
    const found = data.studies.find((item) => item.id === id)
    if (!found) throw notFound(`No existeix l’estudi ${id}.`)
    return structuredClone(found)
  }

  const importStudy = (body: unknown): StudyImportPreview => {
    authorize('study:import')
    const read = readStudyFile(body)
    if (!read) throw invalid('El fitxer no té el format d’un estudi.')
    if (data.studies.some((item) => item.id === read.study.id && item.status === 'active')) {
      read.errors.push({ path: 'id', message: `${read.study.id} ja és un estudi actiu.` })
    }
    // Els forats només estan preparats per a l'estudi d'exemple, tal com és: si el fitxer canvia, ja no serveixen.
    const known = sameProtocol(read.study, importPreview.study)
    const groups = new Set(read.study.activities.flatMap((item) => item.groups))
    const notCalculated = data.agenda.resources
      .filter((item) => item.kind === 'equipment' && groups.has(item.group))
      .map((item): ResourceDemand => ({
        resource_id: item.id, name: item.name, fit: 'unknown', needed_slots: null, free: [],
        note: 'La demo no calcula els forats d’aquest fitxer',
      }))
    const preview: StudyImportPreview = {
      import_id: `IMP-${data.imports.length + 1}`,
      file_name: `${read.study.id.toLowerCase()}.json`,
      study: read.study,
      errors: read.errors,
      shared_resources: known ? importPreview.shared_resources : notCalculated,
      suggested_start: known ? importPreview.suggested_start : null,
    }
    data.imports.push(preview)
    return structuredClone(preview)
  }

  /** La darrera importació d'un estudi que encara no és actiu. */
  const studyImport = (id: string): StudyImportPreview => {
    authorize('study:import')
    const pending = data.studies.some((item) => item.id === id && item.status !== 'active')
    const found = data.imports.findLast((item) => item.study.id === id && item.errors.length === 0)
    if (!pending || !found) throw notFound(`No hi ha cap importació per revisar de ${id}.`)
    return structuredClone(found)
  }

  const usableImport = (importId: string): StudyImportPreview => {
    authorize('study:import')
    const found = data.imports.find((item) => item.import_id === importId)
    if (!found) throw notFound(`No existeix la importació ${importId}.`)
    if (found.errors.length > 0) throw invalid('El fitxer té errors: s’ha de corregir i tornar a pujar.')
    if (data.studies.some((item) => item.id === found.study.id && item.status === 'active')) {
      throw new MockApiError(409, 'already_decided', 'Aquest estudi ja està actiu.')
    }
    return found
  }

  /** Substitueix la versió anterior que encara no era activa. */
  const saveStudy = (target: Study) => {
    const index = data.studies.findIndex((item) => item.id === target.id)
    if (index === -1) data.studies.push(target)
    else data.studies[index] = target
    return structuredClone(studySummary(target))
  }

  const saveStudyDraft = (importId: string): StudySummary =>
    saveStudy({ ...structuredClone(usableImport(importId).study), status: 'draft', period: null })

  const activateStudy = (importId: string, body: { start: string }): StudySummary => {
    const { study: imported } = usableImport(importId)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.start ?? '')) throw invalid('Cal indicar la data d’inici.')
    if (body.start < dayOf(now())) throw invalid('La data d’inici ja ha passat.')
    const lastDay = Math.max(...imported.visits.map((visit) => visit.day_max))
    const target: Study = {
      ...structuredClone(imported),
      status: 'active',
      period: { from: body.start, to: addDays(body.start, lastDay) },
    }
    log({
      action: 'study_activated',
      title: `Estudi ${target.name} activat`,
      detail: `Versió ${target.version}, amb inici ${formatDayLong(body.start)}`,
      affects: [target.id],
      validation: 'approved',
    })
    return saveStudy(target)
  }

  // ---------- Registre ----------

  const audit = (
    query: { from?: string; study_id?: string; participant_id?: string; actor?: string } = {},
  ): AuditEntry[] => {
    authorize('view:audit')
    const participantOf = new Map(data.agenda.appointments.map((item) => [item.id, item.participant_id]))
    const studyOf = new Map(data.participants.map((item) => [item.id, item.study_id]))
    const subjects = (entry: AuditEntry) => entry.affects.map((id) => participantOf.get(id) ?? id)
    return structuredClone(
      data.audit
        .filter((entry) => !query.from || dayOf(entry.at) >= query.from)
        .filter((entry) => !query.actor || entry.actor === query.actor)
        .filter((entry) => !query.participant_id || subjects(entry).includes(query.participant_id))
        .filter((entry) => !query.study_id || subjects(entry).some((id) => (studyOf.get(id) ?? id) === query.study_id))
        // sort és estable: a la mateixa hora, primer la darrera entrada.
        .sort((a, b) => b.at.localeCompare(a.at)),
    )
  }

  // ---------- Demo ----------

  const runScenario = (id: string): Incident => {
    baseSession()
    const open = (target: Incident): Incident => {
      target.base_agenda_version = data.agenda.agenda_version
      readyAt.delete(target.id)
      activeCalculation.delete(target.id)
      data.incidents = [...data.incidents.filter((item) => item.id !== target.id), target]
      refreshParticipants()
      return structuredClone(target)
    }

    if (id === 'E05') return open(seed<Incident>(incidentE05Json))

    if (id === 'E01') {
      const original = initialData()
      const target = original.incidents.find((item) => item.scenario === 'E01')!
      let changed = false
      for (const appointmentId of target.affected_appointments) {
        const initial = original.agenda.appointments.find((item) => item.id === appointmentId)!
        const current = findAppointment(appointmentId)
        if (current.start === initial.start && current.conflict?.incident_id === target.id) continue
        changed = true
        moveCapacity(current, initial.start)
        updateAppointment(appointmentId, (appointment) => {
          const requested = data.incidents.some(
            (item) => item.request && !isClosed(item) && item.affected_appointments.includes(appointmentId),
          )
          Object.assign(appointment, structuredClone(initial), { participant_confirmed: null, change_requested: requested })
        })
      }
      if (changed) data.agenda.agenda_version += 1
      const waiting = original.audit.filter((entry) => entry.incident_id === target.id).map((entry) => entry.id)
      for (const entry of data.audit) if (waiting.includes(entry.id)) entry.validation = 'pending'
      return open(target)
    }

    throw invalid(`Encara no hi ha dades per simular ${id}. De moment només es poden simular E01 i E05.`)
  }

  const login = (id: string): Session => {
    if (!sessions.some((item) => item.user.id === id)) {
      throw new MockApiError(401, 'unauthorized', 'Aquest usuari no existeix a la demo.')
    }
    currentUserId = id
    onUserChange?.(id)
    return session()
  }

  const reset = (): Session => {
    baseSession()
    data = initialData()
    readyAt.clear()
    activeCalculation.clear()
    sequence = 0
    portal.reset()
    if (warm) warmUp()
    return session()
  }

  /** «Reiniciar demo» del portal: les mateixes dades d'inici, sense sessió de coordinació. Cal haver entrat al portal. */
  const resetFromPortal = (): { ok: true } => {
    portal.session()
    data = initialData()
    readyAt.clear()
    activeCalculation.clear()
    sequence = 0
    portal.reset()
    if (warm) warmUp()
    return { ok: true }
  }

  // ---------- Portal del participant ----------

  const portal = createPortalApi({
    // Els dos aparells han de veure el mateix moment: el de coordinació.
    now: sessions[0]!.now,
    data: () => data,
    log,
    updateAppointment,
    openRequest,
    authorize,
    userName,
    accountId: () => currentPortalId,
    setAccountId: (id) => {
      currentPortalId = id
      onPortalChange?.(id)
    },
  })

  return {
    runAs, touch, changes,
    login, session,
    incidents, incident, approve, reject, confirmCancellation, recalculate, remind, takeAction,
    warmUp, agenda, checkMove, move, create, cancel, buildMoveValidation, buildCreateValidation,
    participants, participant, reviewParticipant,
    capacity, availabilitySections, previewBlock, createBlock,
    myDay, saveForm, addAdverseEvent, validateForm,
    studies, study, importStudy, studyImport, saveStudyDraft, activateStudy,
    audit,
    participantMessages: portal.team.messages,
    reviewMessage: portal.team.review,
    replyMessage: portal.team.reply,
    pendingMessages: portal.team.pending,
    runScenario, reset, resetFromPortal,
    portal,
  }
}

export type MockApi = ReturnType<typeof createMockApi>
