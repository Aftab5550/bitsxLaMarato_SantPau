import { expect, it } from 'vitest'
import type { Participant, Study } from '@/api/contract'
import participants from '@/mocks/data/participants.json'
import studies from '@/mocks/data/studies.json'
import { timelineRows, timelineScale } from './timeline-layout'

const [p001] = participants as unknown as Participant[]
const { activities } = studies[0] as unknown as Study

it('una fila per servei i una per prova d’imatge, amb un punt per dia', () => {
  const rows = timelineRows(p001!.appointments, activities)
  expect(rows.map((row) => row.name)).toEqual([
    'Neurologia', 'Infermeria', 'Neuropsicologia', 'Ressonància', 'PET amiloide', 'PET tau',
  ])
  expect(rows[0]!.points.slice(0, 2)).toEqual([
    { day: '2027-02-01', mark: 'done' },
    { day: '2027-02-05', mark: 'scheduled' },
  ])
  expect(rows[3]!.points[0]).toEqual({ day: '2027-02-02', mark: 'conflict' })
})

it('l’escala va de la primera finestra a la darrera, i sense D0 no n’hi ha', () => {
  const scale = timelineScale(p001!.visits)!
  expect(scale.position('2027-01-18')).toBe(0)
  expect(scale.position('2027-08-12', 1)).toBeLessThan(100)
  expect(scale.months).toHaveLength(7)
  expect(timelineScale(p001!.visits.map((visit) => ({ ...visit, window: null })))).toBeNull()
})
