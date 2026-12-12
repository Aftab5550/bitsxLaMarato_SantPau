import type { Appointment } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { StatusTag, type Tone } from './status-tag'

function status(appointment: Appointment): { tone: Tone; label: string } {
  if (appointment.conflict) return { tone: 'critical', label: ca.appointment.conflict }
  if (appointment.change_requested) return { tone: 'pending', label: ca.participants.situation.change_requested }
  const label = ca.appointment[appointment.status]
  if (appointment.status === 'done' || appointment.status === 'confirmed') return { tone: 'confirmed', label }
  return { tone: appointment.status === 'cancelled' ? 'neutral' : 'info', label }
}

/** Estat d'una cita. Un conflicte o una petició pesen més que l'estat de la programació. */
export function AppointmentStatus({ appointment }: { appointment: Appointment }) {
  const { tone, label } = status(appointment)
  return <StatusTag tone={tone}>{label}</StatusTag>
}
