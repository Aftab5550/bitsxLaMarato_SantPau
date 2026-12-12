import type { Activity, Appointment, ISODate, Participant } from '@/api/contract'
import { addDays, dayOf, daysBetween, nextMonth } from '@/lib/dates'

export type Mark = 'done' | 'scheduled' | 'request' | 'conflict'
/** De menys a més important: si el mateix dia n'hi ha dues, es veu la que cal mirar. */
const MARKS: Mark[] = ['done', 'scheduled', 'request', 'conflict']

export const markOf = (item: Appointment): Mark =>
  item.conflict ? 'conflict' : item.change_requested ? 'request' : item.status === 'done' ? 'done' : 'scheduled'

export interface TimelineRow {
  name: string
  points: { day: ISODate; mark: Mark }[]
}

/** Una fila per servei. Imatge se separa per prova, perquè cada equip té el seu calendari. */
export function timelineRows(appointments: readonly Appointment[], activities: readonly Activity[]): TimelineRow[] {
  const rows = new Map<string, Map<ISODate, Mark>>()
  for (const activity of activities) {
    const name = activity.service === 'Imatge' ? activity.short_name : activity.service
    const days = rows.get(name) ?? new Map<ISODate, Mark>()
    for (const item of appointments) {
      if (item.activity_id !== activity.id || item.status === 'cancelled') continue
      const [day, mark] = [dayOf(item.start), markOf(item)]
      const current = days.get(day)
      if (!current || MARKS.indexOf(mark) > MARKS.indexOf(current)) days.set(day, mark)
    }
    if (days.size > 0) rows.set(name, days)
  }
  return [...rows].map(([name, days]) => ({
    name,
    points: [...days].map(([day, mark]) => ({ day, mark })).sort((a, b) => a.day.localeCompare(b.day)),
  }))
}

export interface TimelineScale {
  /** Posició del dia, en % de l'amplada. `offset` 0.5 = al mig del dia. */
  position: (day: ISODate, offset?: number) => number
  contains: (day: ISODate) => boolean
  months: ISODate[]
}

/** De la primera finestra a la darrera. null si encara no n'hi ha cap. */
export function timelineScale(visits: Participant['visits']): TimelineScale | null {
  const windows = visits.flatMap((visit) => visit.window ?? [])
  if (windows.length === 0) return null
  const from = windows.map((window) => window.from).sort()[0]!
  // Uns dies de marge perquè la darrera finestra no toqui la vora.
  const to = addDays(windows.map((window) => window.to).sort().at(-1)!, 6)
  const total = daysBetween(from, to)
  const months: ISODate[] = []
  for (let month = nextMonth(from); month < to; month = nextMonth(month)) months.push(month)
  return {
    position: (day, offset = 0) => ((daysBetween(from, day) + offset) / total) * 100,
    contains: (day) => day >= from && day <= to,
    months,
  }
}
