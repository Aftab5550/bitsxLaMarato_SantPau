import { expect, it } from 'vitest'
import { createMockApi } from '@/mocks/state'
import { visitCalendar } from './ics'

const visit = () => createMockApi({ portalId: 'P001' }).portal.visit('2027-02-02')

it('el calendari diu 08.45 a 09.50 i no conté codis interns', () => {
  const file = visitCalendar(visit())
  expect(file).toContain('\r\nDTSTART:20270202T084500\r\n')
  expect(file).toContain('\r\nDTEND:20270202T095000\r\n')
  expect(file).toContain('Edifici B')
  expect(file).toContain('Ressonància del cervell')
  expect(file).not.toMatch(/RM01|R07|INC-|A05|P001/)
})

it('segueix el format: línies curtes, acabades en CRLF, i comes escapades', () => {
  const file = visitCalendar({ ...visit(), buildings: ['A', 'B'] })
  expect(file.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
  expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true)
  const lines = file.split('\r\n')
  expect(lines.every((line) => new TextEncoder().encode(line).length <= 75 && !line.includes('\n'))).toBe(true)
  expect(file).toMatch(/LOCATION:[^\r]*\\,/)
})
