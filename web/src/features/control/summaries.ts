import type { Appointment, CapacityWeek, IncidentSummary, ISODateTime } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { dayOf, daysBetween, formatDayLong, formatMonth, formatTime } from '@/lib/dates'

/** "La més urgent afecta les cites de demà a partir de les 9.00", o null si no se sap. */
export function urgentText(
  incidents: readonly IncidentSummary[],
  appointments: readonly Appointment[],
  now: ISODateTime,
): string | null {
  const ids = new Set(incidents[0]?.affected_appointments)
  const first = appointments.filter((item) => ids.has(item.id)).map((item) => item.start).sort()[0]
  if (!first) return null
  const days = daysBetween(now, first)
  if (days === 0) return ca.control.urgentToday(formatTime(first))
  if (days === 1) return ca.control.urgentTomorrow(formatTime(first))
  return ca.control.urgentLater(formatDayLong(first), formatTime(first))
}

export const isFull = (week: CapacityWeek) => week.used.length >= week.total_slots

/** Només diu "plena tot el mes" si ho són totes les setmanes que comencen aquest mes. */
export function petTitle(weeks: readonly CapacityWeek[], now: ISODateTime): string {
  const month = dayOf(now).slice(0, 7)
  const thisMonth = weeks.filter((week) => week.week_start.startsWith(month))
  return thisMonth.length > 0 && thisMonth.every(isFull) ? ca.control.petFull(formatMonth(now)) : ca.control.petTitle
}
