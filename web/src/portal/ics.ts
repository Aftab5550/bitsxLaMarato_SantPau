import type { PortalVisit } from '@/api/portal-contract'
import { formatTime } from '@/lib/dates'
import { text } from './text'

const stamp = (iso: string) => `${iso.replace(/[-:]/g, '')}00`
const escapeText = (value: string) => value.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n')

/** El format no admet línies de més de 75 octets: segueixen a la de sota, amb un espai davant. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const parts: string[] = ['']
  let size = 0
  for (const char of line) {
    const length = encoder.encode(char).length
    if (size + length > 74) {
      parts.push('')
      size = 0
    }
    parts[parts.length - 1] += char
    size += length
  }
  return parts.join('\r\n ')
}

/** Cita per al calendari del mòbil. Hores locals, sense zona: la visita és on és el participant. */
export function visitCalendar(visit: PortalVisit): string {
  const description = visit.steps.map((step) => `${formatTime(step.start)} ${step.guide.name}`).join('\n')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//La Meva Ruta//Portal//CA',
    'BEGIN:VEVENT',
    `UID:visita-${visit.date}@la-meva-ruta`,
    `DTSTAMP:${stamp(visit.arrival)}Z`,
    `DTSTART:${stamp(visit.arrival)}`,
    `DTEND:${stamp(visit.ends_at)}`,
    `SUMMARY:${escapeText(text.calendar.title)}`,
    `LOCATION:${escapeText(text.calendar.place(text.visit.building(visit.buildings)))}`,
    `DESCRIPTION:${escapeText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.map(fold).join('\r\n')}\r\n`
}

/** L'enllaç surt de l'app: només hi van el dia, l'hora i el lloc, mai les proves. */
export function googleCalendarUrl(visit: PortalVisit): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: text.calendar.neutral,
    dates: `${stamp(visit.arrival)}/${stamp(visit.ends_at)}`,
    ctz: 'Europe/Madrid',
    location: text.visit.address,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

export function downloadCalendar(visit: PortalVisit) {
  const url = URL.createObjectURL(new Blob([visitCalendar(visit)], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `visita-${visit.date}.ics`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
