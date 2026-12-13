import { describe, expect, it } from 'vitest'
import type { Appointment } from '@/api/contract'
import agendaJson from './data/agenda.json'
import { toAlternative, toAlternatives } from './alternatives'
import type { ReplanOption } from '../../server/planner'

const APPOINTMENTS = agendaJson.appointments as Appointment[]
const ALL_OK = Array.from({ length: 12 }, (_, i) => ({
  rule: `R${String(i + 1).padStart(2, '0')}`,
  ok: true,
}))

describe('toAlternative / toAlternatives', () => {
  it('calcula mètriques i text en català per a una petició d’un sol participant (W4)', () => {
    const option: ReplanOption = {
      changes: [
        {
          participant_id: 'P001',
          visit_id: 'W4',
          activity_id: 'A03',
          start: '2027-03-15T08:30',
          end: '2027-03-15T09:00',
          resource_ids: ['INF01', 'BOX01'],
        },
        {
          participant_id: 'P001',
          visit_id: 'W4',
          activity_id: 'A02',
          start: '2027-03-15T09:05',
          end: '2027-03-15T09:50',
          resource_ids: ['NEU02', 'CON01'],
        },
      ],
      checks: ALL_OK,
    }

    const alt = toAlternative(option, APPOINTMENTS, '2027-02-01T12:10', { initialParticipants: ['P001'] })
    expect(alt.validated).toBe(true)
    expect(alt.summary).toBe('Dilluns 15 de març, de 8.30 a 9.50')
    expect(alt.metrics.appointments_moved).toBe(2)
    expect(alt.metrics.confirmed_moved).toBe(0)
    expect(alt.metrics.day_changes).toEqual(['P001'])
    expect(alt.metrics.last_activity_date).toBe('2027-03-15')
    expect(alt.metrics.min_notice_hours).toBe(1004)
    expect(alt.metrics.other_participants_affected).toEqual([])
    expect(alt.changes[0]!.effect).toBe('4 dies més tard.')
  })

  it('assigna prioritats diferents a tres opcions i quadra les mètriques d’E01', () => {
    const optSameDay: ReplanOption = {
      changes: [
        {
          participant_id: 'P001',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-02T08:00',
          end: '2027-02-02T08:50',
          resource_ids: ['RM01', 'RM_SALA'],
        },
        {
          participant_id: 'P003',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-02T13:00',
          end: '2027-02-02T13:50',
          resource_ids: ['RM01', 'RM_SALA'],
        },
        {
          participant_id: 'P004',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-09T08:00',
          end: '2027-02-09T08:50',
          resource_ids: ['RM01', 'RM_SALA'],
        },
      ],
      checks: ALL_OK,
    }
    const optEarliest: ReplanOption = {
      changes: [
        {
          participant_id: 'P004',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-02T13:00',
          end: '2027-02-02T13:50',
          resource_ids: ['RM01', 'RM_SALA'],
        },
        {
          participant_id: 'P001',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-04T11:15',
          end: '2027-02-04T12:05',
          resource_ids: ['RM01', 'RM_SALA'],
        },
        {
          participant_id: 'P003',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-04T12:15',
          end: '2027-02-04T13:05',
          resource_ids: ['RM01', 'RM_SALA'],
        },
      ],
      checks: ALL_OK,
    }
    const optMoreNotice: ReplanOption = {
      changes: [
        {
          participant_id: 'P001',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-04T10:00',
          end: '2027-02-04T10:50',
          resource_ids: ['RM01', 'RM_SALA'],
        },
        {
          participant_id: 'P003',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-04T11:15',
          end: '2027-02-04T12:05',
          resource_ids: ['RM01', 'RM_SALA'],
        },
        {
          participant_id: 'P004',
          visit_id: 'S',
          activity_id: 'A05',
          start: '2027-02-09T09:00',
          end: '2027-02-09T09:50',
          resource_ids: ['RM01', 'RM_SALA'],
        },
      ],
      checks: ALL_OK,
    }

    const alternatives = toAlternatives(
      [optSameDay, optEarliest, optMoreNotice],
      APPOINTMENTS,
      '2027-02-01T12:00',
      ['P001', 'P003', 'P004'],
    )

    expect(alternatives).toHaveLength(3)
    expect(alternatives.map((item) => item.id)).toEqual(['ALT-A', 'ALT-B', 'ALT-C'])
    // Prioritats úniques i coherents
    expect(new Set(alternatives.map((item) => item.priority)).size).toBe(3)
    expect(alternatives[0]!.priority).toBe('fewer_changes')
    expect(alternatives[1]!.priority).toBe('earliest')
    expect(alternatives[2]!.priority).toBe('more_notice')

    expect(alternatives[0]!.summary).toBe('Manté P001 i P003 el mateix dia')
    expect(alternatives[0]!.metrics).toMatchObject({
      appointments_moved: 3,
      confirmed_moved: 1,
      day_changes: ['P004'],
      last_activity_date: '2027-02-09',
      min_notice_hours: 20,
      extra_presential_days: 1,
      other_participants_affected: [],
    })
    expect(alternatives[0]!.changes[0]!.effect).toContain('La cita estava confirmada.')
  })

  it('amb els recursos de l’agenda, compta l’ús i els canvis d’edifici', () => {
    const base = { participant_id: 'P001', visit_id: 'S' }
    // Un dia amb dues hores obertes a la RM: la cita nova (50 min i 10 de marge) n'ocupa la meitat.
    const world = {
      resources: [
        { id: 'RM01', group: 'RM', name: 'RM 1', building: 'B' as const, kind: 'equipment' as const },
        { id: 'NEU01', group: 'NEU', name: 'Neurologia 1', building: 'A' as const, kind: 'staff' as const },
      ],
      slots: [{ resource_id: 'RM01', start: '2027-02-02T08:00', end: '2027-02-02T14:00', status: 'FREE' as const }],
      blocks: [{ id: 'B', resource_id: 'RM01', start: '2027-02-02T09:00', end: '2027-02-02T13:00', reason: '', incident_id: null }],
    }
    const item = (activity_id: string, start: string, end: string, resource_ids: string[]) =>
      ({ ...base, id: activity_id, activity_id, start, end, resource_ids, status: 'scheduled' }) as unknown as Appointment
    const alt = toAlternative(
      { changes: [{ ...base, activity_id: 'A05', start: '2027-02-02T08:00', end: '2027-02-02T08:50', resource_ids: ['RM01'] }], checks: ALL_OK },
      [item('A05', '2027-02-04T08:00', '2027-02-04T08:50', ['RM01']), item('A02', '2027-02-02T11:00', '2027-02-02T11:45', ['NEU01'])],
      '2027-02-01T12:00', { world },
    )
    expect(alt.metrics).toMatchObject({
      extra_building_changes: 1, peak_use: { resource: 'RM 1', date: '2027-02-02', percent: 50 },
    })
  })
})
