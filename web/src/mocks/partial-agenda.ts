import type { Appointment, Participant } from '@/api/contract'
import agendaJson from './data/agenda.json'
import participantsJson from './data/participants.json'

/**
 * Només per a les proves: crea l'API amb un participant que encara no té totes les cites ni el D0 calculat.
 * A les dades de la demo els deu ja tenen el recorregut sencer.
 */
export function withPartialAgenda<T>(participantId: string, keep: (item: Appointment) => boolean, create: () => T): T {
  const agenda = agendaJson as unknown as { appointments: Appointment[] }
  const participants = participantsJson as unknown as Participant[]
  const index = participants.findIndex((item) => item.id === participantId)
  const full = { appointments: agenda.appointments, participant: participants[index]! }
  const own = full.participant.appointments.filter(keep)
  agenda.appointments = full.appointments.filter((item) => item.participant_id !== participantId || keep(item))
  participants[index] = {
    ...full.participant,
    d0: null,
    appointments: own,
    visits: full.participant.visits.map((visit) => ({
      ...visit,
      window: null,
      status: own.some((item) => item.visit_id === visit.visit_id) ? 'partial' : 'pending',
    })),
  }
  try {
    return create()
  } finally {
    agenda.appointments = full.appointments
    participants[index] = full.participant
  }
}
