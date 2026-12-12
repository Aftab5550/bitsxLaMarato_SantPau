import { describe, expect, it, vi } from 'vitest'
import type { Planner, ReplanOption, ReplanRequest, ReplanResponse } from '../../server/planner'
import { createMockApi } from './state'

const ALL_OK = Array.from({ length: 12 }, (_, i) => ({
  rule: `R${String(i + 1).padStart(2, '0')}`,
  ok: true,
}))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const P001_W4_OPTIONS: ReplanOption[] = [
  {
    changes: [
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A03', start: '2027-03-15T08:30', end: '2027-03-15T09:00', resource_ids: ['INF01', 'BOX01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A02', start: '2027-03-15T09:05', end: '2027-03-15T09:50', resource_ids: ['NEU02', 'CON01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A08', start: '2027-03-15T09:55', end: '2027-03-15T10:15', resource_ids: ['NEU01', 'CON02'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A09', start: '2027-03-15T10:20', end: '2027-03-15T12:20', resource_ids: ['INF01', 'CAD01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A10', start: '2027-03-15T12:30', end: '2027-03-15T12:50', resource_ids: ['NEU02', 'CON01'] },
    ],
    checks: ALL_OK,
  },
  {
    changes: [
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A03', start: '2027-03-16T08:00', end: '2027-03-16T08:30', resource_ids: ['INF01', 'BOX01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A02', start: '2027-03-16T08:35', end: '2027-03-16T09:20', resource_ids: ['NEU02', 'CON01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A08', start: '2027-03-16T09:30', end: '2027-03-16T09:50', resource_ids: ['NEU01', 'CON02'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A09', start: '2027-03-16T09:55', end: '2027-03-16T11:55', resource_ids: ['INF01', 'CAD01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A10', start: '2027-03-16T12:00', end: '2027-03-16T12:20', resource_ids: ['NEU02', 'CON01'] },
    ],
    checks: ALL_OK,
  },
  {
    changes: [
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A03', start: '2027-03-18T09:00', end: '2027-03-18T09:30', resource_ids: ['INF01', 'BOX01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A02', start: '2027-03-18T09:35', end: '2027-03-18T10:20', resource_ids: ['NEU02', 'CON01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A08', start: '2027-03-18T10:30', end: '2027-03-18T10:50', resource_ids: ['NEU01', 'CON02'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A09', start: '2027-03-18T10:55', end: '2027-03-18T12:55', resource_ids: ['INF01', 'CAD01'] },
      { participant_id: 'P001', visit_id: 'W4', activity_id: 'A10', start: '2027-03-18T13:00', end: '2027-03-18T13:20', resource_ids: ['NEU02', 'CON01'] },
    ],
    checks: ALL_OK,
  },
]

describe('càlcul en directe amb el motor', () => {
  it('la petició passa per «calculant» i acaba amb les opcions del motor', async () => {
    const pending = deferred<ReplanResponse>()
    const calls: ReplanRequest[] = []
    const planner: Planner = {
      replan: (req) => {
        calls.push(req)
        return pending.promise
      },
    }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })
    const revBefore = mock.changes().revision

    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other_appointment',
      note: 'Tinc metge',
      preferences: { weekdays: [], part: 'any' },
    })

    const created = mock.incidents().find((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    expect(mock.incident(created.id).status).toBe('calculating')
    expect(calls).toHaveLength(1)
    expect(calls[0]!.avoid_days).toEqual(['2027-03-11'])
    expect(calls[0]!.move).toHaveLength(5)

    pending.resolve({ status: 'ok', options: P001_W4_OPTIONS, reasons: [] })
    await flush()

    const done = mock.incident(created.id)
    expect(done.status).toBe('pending_decision')
    expect(done.action).toBe('choose_alternative')
    expect(done.alternatives).toHaveLength(3)
    expect(mock.changes().revision).toBeGreaterThan(revBefore)
  })

  it('si el motor falla, surten les alternatives preparades', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const planner: Planner = {
      replan: () => Promise.reject(new Error('Motor aturat')),
    }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })

    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other_appointment',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })
    await flush()

    const created = mock.incidents().find((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    const done = mock.incident(created.id)
    expect(done.status).toBe('pending_decision')
    expect(done.alternatives.length).toBeGreaterThan(0)
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('si l’agenda canvia mentre calcula, descarta el resultat i torna a calcular', async () => {
    const first = deferred<ReplanResponse>()
    const second = deferred<ReplanResponse>()
    let count = 0
    const planner: Planner = {
      replan: () => {
        count += 1
        return count === 1 ? first.promise : second.promise
      },
    }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })

    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other_appointment',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })
    const created = mock.incidents().find((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    expect(mock.incident(created.id).status).toBe('calculating')

    // Mentre calcula, coordinació aprova E01 i puja agenda_version de 1 a 2
    mock.approve('INC-E01', {
      alternative_id: 'ALT-A',
      reason: 'Avaria RM',
      agenda_version: mock.session().agenda_version,
    })
    expect(mock.session().agenda_version).toBe(2)

    // Arriba la resposta vella (calculada sobre versió 1): s'ha de descartar i recalcular
    first.resolve({ status: 'ok', options: [P001_W4_OPTIONS[0]!], reasons: [] })
    await flush()
    expect(count).toBe(2)
    expect(mock.incident(created.id).status).toBe('calculating')

    // Arriba la resposta nova (sobre versió 2)
    second.resolve({ status: 'ok', options: [P001_W4_OPTIONS[1]!], reasons: [] })
    await flush()
    const done = mock.incident(created.id)
    expect(done.status).toBe('pending_decision')
    expect(done.base_agenda_version).toBe(2)
    expect(done.alternatives).toHaveLength(1)
    expect(done.alternatives[0]!.changes[0]!.after.start).toBe('2027-03-16T08:00')
  })

  it('si coordinació rebutja mentre calcula, el resultat no la reobre', async () => {
    const pending = deferred<ReplanResponse>()
    const planner: Planner = { replan: () => pending.promise }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })

    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })
    const created = mock.incidents().find((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    expect(mock.incident(created.id).status).toBe('calculating')

    mock.reject(created.id, { reason: 'Parlat per telèfon, manté el dia' })
    expect(mock.incident(created.id).status).toBe('rejected')

    pending.resolve({ status: 'ok', options: P001_W4_OPTIONS, reasons: [] })
    await flush()
    expect(mock.incident(created.id).status).toBe('rejected')
    expect(mock.incident(created.id).alternatives).toEqual([])
  })

  it('dues peticions alhora reben cadascuna les seves opcions', async () => {
    const d1 = deferred<ReplanResponse>()
    const d2 = deferred<ReplanResponse>()
    let index = 0
    const planner: Planner = {
      replan: () => {
        index += 1
        return index === 1 ? d1.promise : d2.promise
      },
    }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })

    // Petició 1: P001 W4 (11 de març)
    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other_appointment',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })
    // Petició 2: P001 W8 (8 d'abril)
    const w8Date = mock.agenda().appointments.find((a) => a.participant_id === 'P001' && a.visit_id === 'W8')!.start.slice(0, 10)
    const w8Appts = mock.agenda().appointments.filter((a) => a.participant_id === 'P001' && a.visit_id === 'W8')
    mock.portal.createRequest({
      visit_date: w8Date,
      kind: 'change_day',
      reason: 'companion',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })

    const reqIncidents = mock.incidents().filter((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))
    expect(reqIncidents).toHaveLength(2)
    const [incA, incB] = reqIncidents
    expect(mock.incident(incA!.id).status).toBe('calculating')
    expect(mock.incident(incB!.id).status).toBe('calculating')

    const w8Option: ReplanOption = {
      changes: w8Appts.map((item) => ({
        participant_id: item.participant_id,
        visit_id: item.visit_id,
        activity_id: item.activity_id,
        start: `2027-04-12${item.start.slice(10)}`,
        end: `2027-04-12${item.end.slice(10)}`,
        resource_ids: [...item.resource_ids],
      })),
      checks: ALL_OK,
    }

    // Resol primer la segona i després la primera
    d2.resolve({ status: 'ok', options: [w8Option], reasons: [] })
    d1.resolve({ status: 'ok', options: [P001_W4_OPTIONS[0]!], reasons: [] })
    await flush()

    const firstInc = mock.incidents().find((item) => item.title.includes('11 de març'))!
    const secondInc = mock.incidents().find((item) => item.id !== firstInc.id && item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    expect(mock.incident(firstInc.id).alternatives[0]!.changes[0]!.visit_id).toBe('W4')
    expect(mock.incident(secondInc.id).alternatives[0]!.changes[0]!.visit_id).toBe('W8')
  })

  it('tancar una franja de NEU01 amb cites dona alternatives', async () => {
    const neuAppt = mockAppointmentForNeu01()
    const planner: Planner = {
      replan: async () => ({
        status: 'ok',
        options: [
          {
            changes: [
              {
                participant_id: neuAppt.participant_id,
                visit_id: neuAppt.visit_id,
                activity_id: neuAppt.activity_id,
                start: '2027-02-01T12:00',
                end: '2027-02-01T12:30',
                resource_ids: ['NEU02', 'CON01'],
              },
            ],
            checks: ALL_OK,
          },
        ],
        reasons: [],
      }),
    }
    const mock = createMockApi({ userId: 'coordinacio', planner })

    const block = mock.createBlock({
      resource_id: 'NEU01',
      start: '2027-02-03T08:00',
      end: '2027-02-03T15:00',
      reason: 'Baixa mèdica',
    })
    expect(block.incident_id).not.toBeNull()
    expect(mock.incident(block.incident_id!).status).toBe('calculating')

    await flush()

    const inc = mock.incident(block.incident_id!)
    expect(inc.status).toBe('pending_decision')
    expect(inc.action).toBe('choose_alternative')
    expect(inc.alternatives).toHaveLength(1)
    expect(inc.alternatives[0]!.changes[0]!.after.resource_ids).toEqual(['NEU02', 'CON01'])
  })

  it('aprovar una opció del motor mou les cites i avisa el participant', async () => {
    const planner: Planner = {
      replan: async () => ({ status: 'ok', options: P001_W4_OPTIONS, reasons: [] }),
    }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })

    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other_appointment',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })
    await flush()

    const incSummary = mock.incidents().find((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    const inc = mock.incident(incSummary.id)
    const chosen = inc.alternatives[0]!

    const resolved = mock.approve(inc.id, {
      alternative_id: chosen.id,
      reason: 'Canvi acordat amb el participant',
      agenda_version: mock.session().agenda_version,
    })
    expect(resolved.status).toBe('resolved')

    const movedA03 = mock.agenda().appointments.find((a) => a.participant_id === 'P001' && a.visit_id === 'W4' && a.activity_id === 'A03')!
    expect(movedA03.start).toBe('2027-03-15T08:30')
    expect(movedA03.change_requested).toBe(false)

    const notices = mock.portal.notices()
    expect(notices.some((n) => n.kind === 'moved' && n.visit_date === '2027-03-15' && n.previous_date === '2027-03-11')).toBe(true)
  })

  it('les prioritats de les opcions són diferents i les mètriques quadren', async () => {
    const planner: Planner = {
      replan: async () => ({ status: 'ok', options: P001_W4_OPTIONS, reasons: [] }),
    }
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', planner })

    mock.portal.createRequest({
      visit_date: '2027-03-11',
      kind: 'change_day',
      reason: 'other_appointment',
      note: '',
      preferences: { weekdays: [], part: 'any' },
    })
    await flush()

    const incSummary = mock.incidents().find((item) => item.type === 'participant_request' && item.affected_participants.includes('P001'))!
    const inc = mock.incident(incSummary.id)
    expect(inc.alternatives).toHaveLength(3)
    const priorities = inc.alternatives.map((item) => item.priority)
    expect(new Set(priorities).size).toBe(3)
    expect(inc.alternatives[0]!.priority).toBe('earliest')
    expect(inc.alternatives[0]!.metrics).toMatchObject({
      appointments_moved: 5,
      day_changes: ['P001'],
      last_activity_date: '2027-03-15',
      extra_presential_days: 0,
      other_participants_affected: [],
    })
  })
})

function mockAppointmentForNeu01() {
  const baseline = createMockApi({ userId: 'coordinacio' })
  return baseline
    .agenda()
    .appointments.find((item) => item.resource_ids.includes('NEU01') && item.start.startsWith('2027-02-03'))!
}

it('en arrencar, E01 es calcula amb el motor; si no hi troba res, queden les preparades', async () => {
  const prepared = createMockApi({ userId: 'coordinacio' }).incident('INC-E01').alternatives
  const option: ReplanOption = {
    changes: prepared[0]!.changes.map((change) => ({
      participant_id: change.participant_id, visit_id: change.visit_id, activity_id: change.activity_id,
      start: change.after.start, end: change.after.end, resource_ids: change.after.resource_ids,
    })),
    checks: ALL_OK,
  }
  const answers: ReplanResponse[] = [
    { status: 'ok', options: [], reasons: [] },
    { status: 'ok', options: [option], reasons: [] },
  ]
  const mock = createMockApi({ userId: 'coordinacio', planner: { replan: async () => answers.shift()! } })
  mock.warmUp()
  expect(mock.incident('INC-E01').status).toBe('pending_decision')
  await flush()
  expect(mock.incident('INC-E01').calculated ?? null).toBeNull()
  expect(mock.incident('INC-E01').alternatives).toEqual(prepared)

  // En restablir la demo es torna a calcular.
  mock.reset()
  await flush()
  expect(mock.incident('INC-E01').calculated!.ms).toBeGreaterThanOrEqual(0)
  expect(mock.incident('INC-E01').alternatives).toHaveLength(1)
})
