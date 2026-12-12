import { describe, expect, it } from 'vitest'
import { addMinutes, startOfWeek } from '@/lib/dates'
import { PATIENT_NAMES } from '@/lib/patients'
import capacity from './data/capacity.json'
import myDay from './data/my-day.json'
import { createMockApi } from './state'

/** Dades que genera `scripts/generate-agenda.py`. Si es tornen a generar, han de seguir quadrant amb la resta de la demo. */
describe('agenda completa', () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  const study_id = 'NEURO-RUTA-02'
  const { appointments, slots } = mock.agenda({ study_id })
  const people = mock.participants({ study_id }).map((item) => mock.participant(item.id))

  it('els deu participants tenen totes les visites del protocol', () => {
    expect(appointments).toHaveLength(478)
    expect(new Set(appointments.map((item) => item.id)).size).toBe(478)
    const visits = mock.study('NEURO-RUTA-02').visits.map((visit) => visit.id)
    expect(people).toHaveLength(10)
    for (const person of people) {
      expect(new Set(person.appointments.map((item) => item.visit_id))).toEqual(new Set(visits))
      expect(person.visits.every((visit) => visit.window !== null && visit.status !== 'pending')).toBe(true)
      expect(person.d0).toBe(person.appointments.find((item) => item.visit_id === 'B' && item.activity_id === 'A09')!.start.slice(0, 10))
      for (const { visit_id, start } of person.appointments) {
        const window = person.visits.find((visit) => visit.visit_id === visit_id)!.window!
        expect(start.slice(0, 10) >= window.from && start.slice(0, 10) <= window.to).toBe(true)
      }
    }
  })

  it('la fitxa i l’agenda porten les mateixes cites', () => {
    const own = people.flatMap((person) => person.appointments)
    expect(own.sort((a, b) => a.id.localeCompare(b.id))).toEqual(appointments.toSorted((a, b) => a.id.localeCompare(b.id)))
  })

  it('cap recurs té dues cites alhora, comptant els 10 minuts de marge, ni cap participant', () => {
    const clashes = (key: (item: (typeof appointments)[number]) => string[], margin: number) => {
      const last = new Map<string, string>()
      return appointments.toSorted((a, b) => a.start.localeCompare(b.start)).flatMap((item) =>
        key(item).filter((id) => {
          const busyUntil = last.get(id) ?? ''
          last.set(id, addMinutes(item.end, margin))
          return item.start < busyUntil
        }),
      )
    }
    expect(clashes((item) => item.resource_ids, 10)).toEqual([])
    expect(clashes((item) => [item.participant_id], 0)).toEqual([])
  })

  it('cada cita futura cap dins de l’horari dels seus recursos, amb el marge', () => {
    const outside = appointments
      .filter((item) => item.status === 'scheduled')
      .flatMap((item) => item.resource_ids.filter((id) => {
        const busyUntil = addMinutes(item.end, 10)
        let covered = item.start
        for (const slot of slots) {
          if (slot.resource_id === id && slot.status !== 'BUSY' && slot.start <= covered && slot.end > covered) covered = slot.end
        }
        return covered < busyUntil
      }).map((id) => `${item.id} ${id}`))
    expect(outside).toEqual([])
  })

  it('la capacitat de PET i ressonància compta les cites de l’agenda', () => {
    for (const resource of capacity.resources) {
      for (const week of resource.weeks) {
        const booked = appointments
          .filter((item) => item.resource_ids.includes(resource.resource_id) && startOfWeek(item.start) === week.week_start)
          .map((item) => `${item.participant_id} ${item.activity_id}`)
        expect(week.used.map((item) => `${item.participant_id} ${item.activity_id}`).sort()).toEqual(booked.sort())
      }
    }
  })

  it('El meu dia de Neurologia 1 coincideix amb l’agenda', () => {
    const on = (date: string) =>
      appointments.filter((item) => item.resource_ids.includes(myDay.resource_id) && item.start.startsWith(date)).map((item) => item.id)
    expect(myDay.today.map((item) => item.id)).toEqual(on(myDay.date))
    expect(myDay.upcoming.map((item) => item.id)).toEqual(on('2027-02-16'))
  })
})

/** Els P011-P016, de `scripts/generate-example-study.py`: omplen la demo sense contradir l'agenda del motor. */
describe('estudi d’exemple en marxa', () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  const { appointments } = mock.agenda()
  const everyone = mock.participants()
  const live = appointments.filter((item) => item.status !== 'cancelled')

  it('cap prova surt dues vegades a l’agenda', () => {
    const keys = live.map((item) => `${item.participant_id} ${item.visit_id} ${item.activity_id}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('cap recurs té dues cites alhora entre els dos estudis, comptant el marge', () => {
    const busy = new Map<string, string>()
    const clashes = live.toSorted((a, b) => a.start.localeCompare(b.start)).flatMap((item) =>
      item.resource_ids.filter((id) => {
        const until = busy.get(id) ?? ''
        busy.set(id, addMinutes(item.end, 10))
        return item.start < until
      }),
    )
    expect(clashes).toEqual([])
  })

  it('hi ha pacients en set fases, i la fase surt de les visites tancades', () => {
    expect(everyone).toHaveLength(16)
    expect(new Set(everyone.map((item) => item.progress.current))).toEqual(
      new Set(['S', 'B', 'W4', 'W8', 'W12', 'W20', 'W24']),
    )
    const { soa, visits } = mock.study('NEURO-RUTA-01')
    for (const { id, progress } of everyone.filter((item) => item.study_id === 'NEURO-RUTA-01')) {
      const person = mock.participant(id)
      const closed = person.visits.filter((visit) => visit.status === 'completed')
      expect(closed).toHaveLength(progress.closed)
      expect(visits[progress.closed]!.id).toBe(progress.current)
      for (const { visit_id } of closed) {
        const done = new Set(
          person.appointments.filter((item) => item.visit_id === visit_id && item.status === 'done').map((item) => item.activity_id),
        )
        expect(Object.keys(soa).filter((activity) => soa[activity]![visit_id] === 'X' && !done.has(activity))).toEqual([])
      }
    }
  })

  it('tots els pacients tenen nom, però el registre i l’agenda només porten codis', () => {
    expect(everyone.filter((item) => !PATIENT_NAMES[item.id])).toEqual([])
    const data = JSON.stringify([mock.audit(), appointments, mock.incidents()])
    expect(Object.values(PATIENT_NAMES).filter((name) => data.includes(name))).toEqual([])
  })
})
