import { patientLabel } from '@/lib/patients'
import type { AgendaResponse, Appointment, Resource, User } from '@/api/contract'
import { canSeeResource } from '@/app/permissions'
import type { AppointmentTone } from '@/components/appointment-block'
import type { StatusTag } from '@/components/status-tag'
import { ca } from '@/i18n/ca'
import type { ComponentProps } from 'react'
import { formatDayShort, formatTimeRange } from '@/lib/dates'
import { lowerFirst } from '@/lib/text'

export const GROUPS = ['resource', 'staff', 'participant', 'study'] as const
export type Grouping = (typeof GROUPS)[number]

export interface AgendaRow {
  id: string
  name: string
  detail?: string
  /** Només les files de recurs tenen disponibilitat i bloquejos. */
  resource?: Resource
  appointments: Appointment[]
}

export interface AgendaNames {
  activity: (studyId: string, activityId: string) => string
  study: (studyId: string) => string
}

/** Cites que l'usuari pot veure, sense les cancel·lades. */
export function visibleAppointments(agenda: AgendaResponse, user: User): Appointment[] {
  const seen = new Set(agenda.resources.filter((item) => canSeeResource(user, item)).map((item) => item.id))
  return agenda.appointments
    .filter((item) => item.status !== 'cancelled' && item.resource_ids.some((id) => seen.has(id)))
    .sort((a, b) => a.start.localeCompare(b.start))
}

export function buildRows(
  grouping: Grouping,
  agenda: AgendaResponse,
  user: User,
  studyName: AgendaNames['study'],
): { rows: AgendaRow[]; spaces: AgendaRow[] } {
  const appointments = visibleAppointments(agenda, user)
  const toRow = (resource: Resource): AgendaRow => ({
    id: resource.id,
    name: resource.name,
    detail: resource.id,
    resource,
    appointments: appointments.filter((item) => item.resource_ids.includes(resource.id)),
  })
  const resources = agenda.resources.filter((item) => canSeeResource(user, item))

  switch (grouping) {
    case 'resource':
      return {
        rows: resources.filter((item) => item.kind !== 'space').map(toRow),
        spaces: resources.filter((item) => item.kind === 'space').map(toRow),
      }
    case 'staff':
      return { rows: resources.filter((item) => item.kind === 'staff').map(toRow), spaces: [] }
    case 'participant': {
      const ids = [...new Set(appointments.map((item) => item.participant_id))].sort()
      const rows = ids.map((id) => ({ id, name: patientLabel(id), appointments: appointments.filter((item) => item.participant_id === id) }))
      return { rows, spaces: [] }
    }
    case 'study': {
      const ids = [...new Set(appointments.map((item) => item.study_id))]
      const rows = ids.map((id) => ({
        id,
        name: studyName(id),
        appointments: appointments.filter((item) => item.study_id === id),
      }))
      return { rows, spaces: [] }
    }
  }
}

export function appointmentTone(item: Appointment): AppointmentTone {
  if (item.conflict) return 'conflict'
  if (item.change_requested) return 'request'
  if (item.status === 'done' || item.status === 'confirmed' || item.status === 'proposed') return item.status
  return 'scheduled'
}

/** Com `appointmentTone`, però distingeix les cites en curs, que es pinten com les programades. */
export function appointmentState(item: Appointment): string {
  const tone = appointmentTone(item)
  return ca.agenda.tone[tone === 'scheduled' ? (item.status as 'scheduled' | 'in_progress') : tone]
}

export const TONE_TAG: Record<AppointmentTone, ComponentProps<typeof StatusTag>['tone']> = {
  scheduled: 'info', confirmed: 'confirmed', conflict: 'critical', proposed: 'pending', done: 'neutral', request: 'pending',
}

export function describeAppointment(item: Appointment, names: AgendaNames): string {
  return ca.agenda.describe(
    item.participant_id,
    lowerFirst(names.activity(item.study_id, item.activity_id)),
    `${formatDayShort(item.start)}, de ${formatTimeRange(item.start, item.end)}`,
    lowerFirst(appointmentState(item)),
  )
}

/** Una cita en conflicte només ho és per l'espai si l'espai és el que està bloquejat. */
export function spaceConflicts(spaces: readonly AgendaRow[], agenda: AgendaResponse): number {
  return spaces
    .flatMap((row) => row.appointments.map((item) => ({ item, id: row.id })))
    .filter(
      ({ item, id }) =>
        item.conflict &&
        agenda.blocks.some((block) => block.resource_id === id && block.start < item.end && item.start < block.end),
    ).length
}

export interface ConflictGroup {
  incidentId: string
  appointments: Appointment[]
  cause: string
}

/** Cites que no es poden fer, juntes per imprevist. La causa la diu l'API: bloqueig o missatge de la regla. */
export function conflictGroups(appointments: readonly Appointment[], agenda: AgendaResponse): ConflictGroup[] {
  const groups = new Map<string, ConflictGroup>()
  for (const item of appointments) {
    if (!item.conflict) continue
    const { incident_id: incidentId, message } = item.conflict
    const group = groups.get(incidentId)
    if (group) {
      group.appointments.push(item)
      continue
    }
    const block = agenda.blocks.find((candidate) => candidate.incident_id === incidentId)
    const resource = agenda.resources.find((candidate) => candidate.id === block?.resource_id)
    groups.set(incidentId, {
      incidentId,
      appointments: [item],
      cause:
        block && resource
          ? ca.agenda.blockCause(resource.name, block.reason, formatTimeRange(block.start, block.end))
          : message,
    })
  }
  return [...groups.values()]
}
