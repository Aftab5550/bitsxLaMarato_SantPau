/**
 * Dates de l'API: text ISO local sense zona ("2027-02-02T09:00") o dia ("2027-02-02").
 * Els càlculs es fan en UTC perquè el fus horari del navegador no hi intervingui.
 * Aquí no hi ha cap "ara": el rellotge de la web és session.now.
 */
import type { ISODate, ISODateTime } from '@/api/contract'

const WEEKDAYS = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'] as const
const WEEKDAYS_SHORT = ['Dg.', 'Dl.', 'Dt.', 'Dc.', 'Dj.', 'Dv.', 'Ds.'] as const
const MONTHS = [
  'gener', 'febrer', 'març', 'abril', 'maig', 'juny',
  'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre',
] as const
const MONTHS_SHORT = [
  'gen.', 'febr.', 'març', 'abr.', 'maig', 'juny',
  'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.',
] as const

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

function toUTC(iso: ISODate | ISODateTime): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso)
  if (!match) throw new RangeError(`Data no vàlida: ${iso}`)
  const [, year, month, day, hour = '0', minute = '0'] = match
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)))
}

// ---------- Càlcul ----------

export function dayOf(iso: ISODate | ISODateTime): ISODate {
  return iso.slice(0, 10)
}

/** 1 = dilluns … 7 = diumenge */
export function isoWeekday(iso: ISODate | ISODateTime): number {
  return toUTC(iso).getUTCDay() || 7
}

export function addDays(day: ISODate, days: number): ISODate {
  return new Date(toUTC(day).getTime() + days * DAY).toISOString().slice(0, 10)
}

export function addMinutes(at: ISODateTime, minutes: number): ISODateTime {
  return new Date(toUTC(at).getTime() + minutes * MINUTE).toISOString().slice(0, 16)
}

export function minutesBetween(from: ISODateTime, to: ISODateTime): number {
  return (toUTC(to).getTime() - toUTC(from).getTime()) / MINUTE
}

export function daysBetween(from: ISODate | ISODateTime, to: ISODate | ISODateTime): number {
  return (toUTC(dayOf(to)).getTime() - toUTC(dayOf(from)).getTime()) / DAY
}

export function startOfWeek(iso: ISODate | ISODateTime): ISODate {
  return addDays(dayOf(iso), 1 - isoWeekday(iso))
}

// ---------- Text ----------

/** 9.00 */
export function formatTime(at: ISODateTime): string {
  const date = toUTC(at)
  return `${date.getUTCHours()}.${String(date.getUTCMinutes()).padStart(2, '0')}`
}

/** 9.00 a 9.50 */
export function formatTimeRange(start: ISODateTime, end: ISODateTime): string {
  return `${formatTime(start)} a ${formatTime(end)}`
}

/** Dt. 2 */
export function formatDayShort(iso: ISODate | ISODateTime): string {
  const date = toUTC(iso)
  return `${WEEKDAYS_SHORT[date.getUTCDay()]} ${date.getUTCDate()}`
}

/** 2 de febrer, 1 d’abril */
export function formatDayMonth(iso: ISODate | ISODateTime): string {
  const date = toUTC(iso)
  const month = MONTHS[date.getUTCMonth()]!
  return `${date.getUTCDate()} ${/^[aeiou]/.test(month) ? 'd’' : 'de '}${month}`
}

/** dimarts 2 de febrer */
export function formatDayLong(iso: ISODate | ISODateTime): string {
  return `${WEEKDAYS[toUTC(iso).getUTCDay()]} ${formatDayMonth(iso)}`
}

/** dilluns 1 de febrer de 2027 */
export function formatDayFull(iso: ISODate | ISODateTime): string {
  return `${formatDayLong(iso)} de ${toUTC(iso).getUTCFullYear()}`
}

/** 1 febr. */
export function formatDayMonthShort(iso: ISODate | ISODateTime): string {
  const date = toUTC(iso)
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`
}

/** febrer */
export function formatMonth(iso: ISODate | ISODateTime): string {
  return MONTHS[toUTC(iso).getUTCMonth()]!
}

/** al febrer, a l’abril */
export function formatInMonth(iso: ISODate | ISODateTime): string {
  const month = formatMonth(iso)
  return `${/^[aeiou]/.test(month) ? 'a l’' : 'al '}${month}`
}

/** De febrer a setembre de 2027, D’octubre de 2027 a gener de 2028 */
export function formatMonthSpan(from: ISODate, to: ISODate): string {
  const first = formatMonth(from)
  const start = `${/^[aeiou]/.test(first) ? 'D’' : 'De '}${first}`
  const year = ` de ${to.slice(0, 4)}`
  if (from.slice(0, 7) === to.slice(0, 7)) return `${start}${year}`
  const startYear = from.slice(0, 4) === to.slice(0, 4) ? '' : ` de ${from.slice(0, 4)}`
  return `${start}${startYear} a ${formatMonth(to)}${year}`
}

/** Dilluns = 1: "dimecres i divendres" es fa amb formatList. */
export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday % 7]!
}

/** Primer dia del mes següent */
export function nextMonth(iso: ISODate | ISODateTime): ISODate {
  return `${addDays(`${iso.slice(0, 7)}-01`, 31).slice(0, 7)}-01`
}

/** Dt. */
export function formatWeekday(iso: ISODate | ISODateTime): string {
  return WEEKDAYS_SHORT[toUTC(iso).getUTCDay()]!
}

// "u" i "onze" comencen per vocal: porten apòstrof.
const elidesDay = (iso: ISODate | ISODateTime) => [1, 11].includes(toUTC(iso).getUTCDate())

/** del 3 de febrer, de l’11 de març */
export function formatOfDay(iso: ISODate | ISODateTime): string {
  return `${elidesDay(iso) ? 'de l’' : 'del '}${formatDayMonth(iso)}`
}

/** del 21 al 25 de febrer, de l’1 al 5 de febrer, del 28 de febrer al 3 de març */
export function formatDayRange(from: ISODate, to: ISODate): string {
  const start = from.slice(0, 7) === to.slice(0, 7) ? String(toUTC(from).getUTCDate()) : formatDayMonth(from)
  return `${elidesDay(from) ? 'de l’' : 'del '}${start} ${elidesDay(to) ? 'a l’' : 'al '}${formatDayMonth(to)}`
}

/** Dt. 2, 9.00 */
export function formatDayTime(at: ISODateTime): string {
  return `${formatDayShort(at)}, ${formatTime(at)}`
}
