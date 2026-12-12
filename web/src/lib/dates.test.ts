import { describe, expect, it } from 'vitest'
import {
  formatDayRange, formatInMonth, formatMonthSpan, nextMonth, weekdayName, addDays, addMinutes, daysBetween, formatDayFull, formatDayLong, formatDayMonth, formatDayMonthShort,
  formatDayShort, formatDayTime, formatTime, formatTimeRange, isoWeekday, minutesBetween, startOfWeek,
} from './dates'

describe('format de dates', () => {
  it('escriu les hores amb punt i sense zero inicial', () => {
    expect(formatTime('2027-02-02T09:00')).toBe('9.00')
    expect(formatTime('2027-02-02T13:05')).toBe('13.05')
    expect(formatTimeRange('2027-02-02T09:00', '2027-02-02T09:50')).toBe('9.00 a 9.50')
  })

  it('escriu els dies curts, llargs i complets', () => {
    expect(formatDayShort('2027-02-02')).toBe('Dt. 2')
    expect(formatDayTime('2027-02-02T09:00')).toBe('Dt. 2, 9.00')
    expect(formatDayLong('2027-02-02')).toBe('dimarts 2 de febrer')
    expect(formatDayFull('2027-02-01T12:10')).toBe('dilluns 1 de febrer de 2027')
    expect(formatDayMonthShort('2027-02-01')).toBe('1 febr.')
    expect(formatDayMonthShort('2027-03-01')).toBe('1 març')
  })

  it('apostrofa els mesos que comencen per vocal', () => {
    expect(formatDayMonth('2027-04-01')).toBe('1 d’abril')
    expect(formatDayMonth('2027-08-03')).toBe('3 d’agost')
    expect(formatDayMonth('2027-10-03')).toBe('3 d’octubre')
  })

  it('escriu intervals de dies', () => {
    expect(formatDayRange('2027-02-21', '2027-02-25')).toBe('del 21 al 25 de febrer')
    expect(formatDayRange('2027-02-01', '2027-02-05')).toBe('de l’1 al 5 de febrer')
    expect(formatDayRange('2027-02-28', '2027-03-03')).toBe('del 28 de febrer al 3 de març')
  })

  it('sap el nom del dia i el mes següent', () => {
    expect([1, 3, 7].map(weekdayName)).toEqual(['dilluns', 'dimecres', 'diumenge'])
    expect([nextMonth('2027-01-31T10:00'), nextMonth('2027-12-01')]).toEqual(['2027-02-01', '2028-01-01'])
  })

  it('diu mesos i períodes', () => {
    expect(['2027-02-01', '2027-04-01'].map(formatInMonth)).toEqual(['al febrer', 'a l’abril'])
    expect(formatMonthSpan('2027-02-01', '2027-09-14')).toBe('De febrer a setembre de 2027')
    expect(formatMonthSpan('2027-10-01', '2028-01-14')).toBe('D’octubre de 2027 a gener de 2028')
    expect(formatMonthSpan('2027-04-01', '2027-04-20')).toBe('D’abril de 2027')
  })

  it('rebutja textos que no són dates', () => {
    expect(() => formatTime('demà')).toThrow(RangeError)
  })
})

describe('càlcul de dates', () => {
  it('suma dies i minuts travessant mesos i canvis d’hora', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addMinutes('2027-02-02T23:50', 20)).toBe('2027-02-03T00:10')
    // El 28 de març de 2027 canvia l'hora a Madrid
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(addMinutes('2027-03-28T01:30', 60)).toBe('2027-03-28T02:30')
  })

  it('calcula durades, dia i inici de la setmana', () => {
    expect(minutesBetween('2027-02-02T09:00', '2027-02-02T09:50')).toBe(50)
    expect(isoWeekday('2027-02-07')).toBe(7)
    expect(startOfWeek('2027-02-07')).toBe('2027-02-01')
    expect(startOfWeek('2027-02-01T12:10')).toBe('2027-02-01')
  })
})
