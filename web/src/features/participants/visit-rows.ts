import type { Activity, Appointment, Participant, Study } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { formatDayMonth, formatDayTime, formatTime, formatWeekday } from '@/lib/dates'
import { lowerFirst } from '@/lib/text'

const text = ca.participant

/** Dl. 1, 9.00. D'un altre mes: Dj. 8 d’abril, 8.00 */
export const when = (at: string, now: string) =>
  at.slice(0, 7) === now.slice(0, 7) ? formatDayTime(at) : `${formatWeekday(at)} ${formatDayMonth(at)}, ${formatTime(at)}`

export function resultText({ result, status }: Appointment, now: string): string {
  // La data prevista només val quan la prova ja s'ha fet.
  return result.status === 'pending' && result.expected_at && status === 'done'
    ? text.result.expected(lowerFirst(when(result.expected_at, now)))
    : text.result[result.status]
}

export interface VisitRow {
  activity: Activity
  appointment: Appointment | undefined
  /** Informes que han d'arribar abans, segons l'API. */
  waits: number
}

/** Les cites de la visita, per ordre, i al final les proves obligatòries que encara no en tenen. */
export function visitRows(participant: Participant, study: Study, visitId: string): VisitRow[] {
  const appointments = participant.appointments
    .filter((item) => item.visit_id === visitId && item.status !== 'cancelled')
    .sort((a, b) => a.start.localeCompare(b.start))
  const find = (id: string) => study.activities.find((activity) => activity.id === id)
  const scheduled = appointments.flatMap((appointment) => {
    const activity = find(appointment.activity_id)
    const waits = appointments.filter((item) => item.needed_by?.activity_id === appointment.activity_id).length
    return activity ? [{ activity, appointment, waits }] : []
  })
  const missing = study.activities
    .filter(
      (activity) =>
        study.soa[activity.id]?.[visitId] === 'X' && !appointments.some((item) => item.activity_id === activity.id),
    )
    .map((activity) => ({ activity, appointment: undefined, waits: 0 }))
  return [...scheduled, ...missing]
}
