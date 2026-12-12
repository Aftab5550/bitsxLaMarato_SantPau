import { expect, it } from 'vitest'
import type { Appointment, CalendarSlot, SlotStatus } from '@/api/contract'
import { assignLanes, availableRanges, axisRange, dayAxis, gaps, labelSpot, position, type Range } from './layout'

const at = (time: string) => `2027-02-02T${time}`
const range = (start: string, end: string): Range => ({ start: at(start), end: at(end) })
const slot = (start: string, end: string, status: SlotStatus): CalendarSlot => ({ resource_id: 'RM01', status, ...range(start, end) })
const frame = axisRange('2027-02-02', { from: 8, to: 15 })

it('l’eix va de 8 a 15 i s’amplia amb les cites de fora', () => {
  expect(dayAxis([])).toEqual({ from: 8, to: 15 })
  expect(dayAxis([range('09:00', '15:00')])).toEqual({ from: 8, to: 15 })
  expect(dayAxis([range('07:30', '08:00'), range('14:30', '15:10')])).toEqual({ from: 7, to: 16 })
  expect(axisRange('2027-02-02', { from: 7, to: 16 })).toEqual(range('07:00', '16:00'))
})

it('situa una cita en percentatge i la retalla pels extrems', () => {
  expect(position(range('08:00', '15:00'), frame)).toEqual({ left: '0%', width: '100%' })
  expect(position(range('11:30', '15:00'), frame)).toEqual({ left: '50%', width: '50%' })
  expect(position(range('07:00', '11:30'), frame)).toEqual({ left: '0%', width: '50%' })
  expect(position(range('15:00', '16:00'), frame)).toBeNull()
})

it('sense franja no hi ha disponibilitat, i l’ocupació externa tampoc no ho és', () => {
  expect(availableRanges([])).toEqual([])
  const ranges = availableRanges([
    slot('12:30', '13:00', 'BUSY'), slot('13:00', '14:00', 'FREE'), slot('08:00', '09:00', 'FREE'),
    slot('09:00', '12:30', 'RESERVED'),
  ])
  expect(ranges).toEqual([range('08:00', '12:30'), range('13:00', '14:00')])
  expect(gaps(ranges, frame)).toEqual([range('12:30', '13:00'), range('14:00', '15:00')])
  expect(gaps([], frame)).toEqual([frame])
})

it('el motiu del bloqueig va al forat més llarg', () => {
  const appointments = [range('12:15', '13:05'), range('09:00', '09:50'), range('10:10', '11:00')]
  expect(labelSpot(range('09:00', '13:00'), appointments)).toEqual(range('11:00', '12:15'))
  expect(labelSpot(range('09:00', '09:30'), appointments)).toBeNull()
})

it('les cites que coincideixen van en línies diferents', () => {
  const item = (id: string, start: string, end: string) => ({ id, ...range(start, end) }) as Appointment
  const { lanes, laneOf } = assignLanes([item('c', '10:00', '11:00'), item('a', '09:00', '10:00'), item('b', '09:30', '10:30')])
  expect(lanes).toBe(2)
  expect(Object.fromEntries(laneOf)).toEqual({ a: 0, b: 1, c: 0 })
  expect(assignLanes([]).lanes).toBe(1)
})
