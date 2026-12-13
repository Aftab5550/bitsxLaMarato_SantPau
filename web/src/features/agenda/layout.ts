/** Geometria de l'agenda de dia. Les posicions són percentatges de l'eix: la graella s'adapta a l'amplada. */
import type { Appointment, CalendarSlot, ISODateTime } from '@/api/contract'
import { addMinutes, dayOf, minutesBetween } from '@/lib/dates'

export interface Range {
  start: ISODateTime
  end: ISODateTime
}
/** Hores senceres */
export interface Axis {
  from: number
  to: number
}

const DEFAULT_AXIS: Axis = { from: 8, to: 15 }
const pad = (hour: number) => String(hour).padStart(2, '0')

export const hoursOf = (axis: Axis) => Array.from({ length: axis.to - axis.from }, (_, index) => axis.from + index)

/** De 8.00 a 15.00, i més si hi ha cites fora d'aquestes hores. */
export function dayAxis(appointments: readonly Range[]): Axis {
  return appointments.reduce<Axis>((axis, { start, end }) => {
    const last = minutesBetween(`${dayOf(end)}T00:00`, end) / 60
    return { from: Math.min(axis.from, Number(start.slice(11, 13))), to: Math.max(axis.to, Math.ceil(last)) }
  }, DEFAULT_AXIS)
}

export function axisRange(day: string, axis: Axis): Range {
  return { start: `${day}T${pad(axis.from)}:00`, end: addMinutes(`${day}T00:00`, axis.to * 60) }
}

/** Posició dins l'eix, retallada pels extrems. null si en queda fora. */
export function position(range: Range, frame: Range): { left: string; width: string } | null {
  const start = range.start > frame.start ? range.start : frame.start
  const end = range.end < frame.end ? range.end : frame.end
  if (start >= end) return null
  const percent = (minutes: number) => `${(minutes / minutesBetween(frame.start, frame.end)) * 100}%`
  return { left: percent(minutesBetween(frame.start, start)), width: percent(minutesBetween(start, end)) }
}

/** Franges en què el recurs està disponible, juntant les que es toquen. BUSY és ocupació d'altres serveis. */
export function availableRanges(slots: readonly CalendarSlot[]): Range[] {
  const ranges: Range[] = []
  const open = slots.filter((slot) => slot.status !== 'BUSY').sort((a, b) => a.start.localeCompare(b.start))
  for (const { start, end } of open) {
    const last = ranges.at(-1)
    if (last && start <= last.end) last.end = end > last.end ? end : last.end
    else ranges.push({ start, end })
  }
  return ranges
}

/** El que queda de `frame` fora de `ranges`, que han d'estar ordenades. */
export function gaps(ranges: readonly Range[], frame: Range): Range[] {
  const result: Range[] = []
  let cursor = frame.start
  for (const { start, end } of ranges) {
    if (start > cursor) result.push({ start: cursor, end: start < frame.end ? start : frame.end })
    if (end > cursor) cursor = end
    if (cursor >= frame.end) break
  }
  if (cursor < frame.end) result.push({ start: cursor, end: frame.end })
  return result.filter((range) => range.start < range.end)
}

const longest = (ranges: readonly Range[]) =>
  ranges.reduce<Range | null>(
    (best, range) =>
      !best || minutesBetween(range.start, range.end) > minutesBetween(best.start, best.end) ? range : best,
    null,
  )

/** On escriure el motiu d'un bloqueig sense tapar cap cita: el forat més llarg. */
export function labelSpot(block: Range, appointments: readonly Range[]): Range | null {
  return longest(gaps([...appointments].sort((a, b) => a.start.localeCompare(b.start)), block))
}

/** Reparteix les cites que coincideixen en línies. Per recurs, normalment n'hi ha una de sola. */
export function assignLanes(appointments: readonly Appointment[]): { lanes: number; laneOf: Map<string, number> } {
  const ends: ISODateTime[] = []
  const laneOf = new Map<string, number>()
  for (const item of [...appointments].sort((a, b) => a.start.localeCompare(b.start))) {
    const free = ends.findIndex((end) => end <= item.start)
    const lane = free === -1 ? ends.length : free
    ends[lane] = item.end
    laneOf.set(item.id, lane)
  }
  return { lanes: Math.max(1, ends.length), laneOf }
}

/** Espais lliures d'un recurs un dia: franges disponibles menys cites (amb el marge) i bloquejos. */
export function freeRanges(
  slots: readonly CalendarSlot[],
  busy: readonly Range[],
  margin: number,
  from: ISODateTime,
  minMinutes = 20,
): Range[] {
  const taken = busy.map((item) => ({ start: item.start, end: addMinutes(item.end, margin) })).sort((a, b) => a.start.localeCompare(b.start))
  return availableRanges(slots)
    .flatMap((range) => gaps(taken, range))
    .map((range) => (range.start < from ? { ...range, start: from } : range))
    .filter((range) => range.start < range.end && minutesBetween(range.start, range.end) >= minMinutes)
}
