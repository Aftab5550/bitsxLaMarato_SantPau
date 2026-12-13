import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Alternative } from '@/api/contract'
import type { NewPortalRequest } from '@/api/portal-contract'
import { addMinutes, daysBetween, isoWeekday, minutesBetween } from '@/lib/dates'
import { text } from '@/portal/text'
import portalJson from './data/portal.json'
import requestW4 from './data/request-w4.json'
import { withPartialAgenda } from './partial-agenda'
import { dispatch, type ApiCall } from './routes'
import { CALCULATING_MS, createMockApi, MockApiError, type MockApi } from './state'

const password = portalJson.password
const portalAs = (portalId: string) => createMockApi({ portalId }).portal
/** Coordinació i el portal sobre les mateixes dades. */
const both = (portalId: string) => createMockApi({ userId: 'coordinacio', portalId })

function failure(action: () => unknown) {
  try {
    action()
  } catch (error) {
    if (error instanceof MockApiError) return { status: error.status, code: error.body.code, message: error.body.message }
    throw error
  }
  throw new Error('S’esperava un error de l’API')
}

describe('entrada', () => {
  it('cada participant entra amb el seu codi i té tots els permisos sobre les seves dades', () => {
    const { portal } = createMockApi()
    expect(portal.login({ code: 'P001', password })).toEqual({
      account_id: 'P001',
      kind: 'participant',
      label: 'P001',
      participant_id: 'P001',
      permissions: ['view_agenda', 'receive_reminders', 'manage_appointments'],
      now: '2027-02-01T12:10',
      logged_in_at: '2027-02-01T12:10',
    })
    expect(portal.session().participant_id).toBe('P001')
    for (let n = 1; n <= 10; n += 1) {
      const code = `P${String(n).padStart(3, '0')}`
      expect(portal.login({ code, password }).participant_id).toBe(code)
    }
  })

  it('el codi no distingeix majúscules ni espais', () => {
    expect(createMockApi().portal.login({ code: ' p001 ', password }).account_id).toBe('P001')
    expect(createMockApi().portal.login({ code: 'P 001', password }).account_id).toBe('P001')
  })

  it('la filla de P001 entra amb el seu codi i no pot gestionar cites', () => {
    expect(createMockApi().portal.login({ code: 'FAM01', password })).toMatchObject({
      kind: 'relative',
      label: 'Filla de P001',
      participant_id: 'P001',
      permissions: ['view_agenda', 'receive_reminders'],
    })
  })

  it('no diu si ha fallat el codi o la contrasenya', () => {
    const { portal } = createMockApi()
    const wrongPassword = failure(() => portal.login({ code: 'P001', password: 'cap' }))
    expect(wrongPassword).toMatchObject({ status: 401, code: 'unauthorized' })
    expect(failure(() => portal.login({ code: 'P099', password }))).toEqual(wrongPassword)
    expect(failure(() => portal.login({} as { code: string; password: string }))).toEqual(wrongPassword)
    expect(failure(() => portal.session()).status).toBe(401)
  })

  it('la sessió professional i la del portal conviuen', () => {
    const mock = createMockApi({ userId: 'coordinacio' })
    const post = (path: string, body: unknown): ApiCall => ({ method: 'POST', url: new URL(path, 'http://x'), body })
    const { identity } = mock.runAs({ userId: 'neu01', portalId: null }, () =>
      dispatch(mock, post('/api/portal/login', { code: 'P002', password })),
    )
    expect(identity).toEqual({ userId: 'neu01', portalId: 'P002' })
    mock.runAs(identity, () => {
      expect(mock.session().user.role).toBe('professional')
      expect(mock.portal.session().participant_id).toBe('P002')
    })
    expect(failure(() => mock.portal.session()).status).toBe(401)
  })

  it('després de sortir respon 401', () => {
    const { portal } = createMockApi()
    portal.login({ code: 'P001', password })
    expect(portal.logout()).toEqual({ ok: true })
    expect(failure(() => portal.session()).status).toBe(401)
  })

  it('recorda el compte en recarregar i avisa quan canvia', () => {
    const changes: (string | null)[] = []
    const { portal }: MockApi = createMockApi({ portalId: 'P003', onPortalChange: (id) => changes.push(id) })
    expect(portal.session().participant_id).toBe('P003')
    portal.login({ code: 'FAM01', password })
    portal.logout()
    expect(changes).toEqual(['FAM01', null])
  })
})

describe('visites', () => {
  it('l’agenda de P001 comença amb avui en curs i demà en revisió', () => {
    const { stage, visits } = portalAs('P001').visits()
    expect(stage).toEqual({ position: 1, total: 8, name: 'Selecció' })
    expect(visits.slice(0, 2).map((v) => [v.date, v.state])).toEqual([
      ['2027-02-01', 'in_progress'],
      ['2027-02-02', 'under_review'],
    ])
    expect(visits[1]).toMatchObject({
      arrival: '2027-02-02T08:45', ends_at: '2027-02-02T09:50', buildings: ['B'], visit_name: 'Selecció',
      day_number: 2, day_count: 4, can_confirm: false, can_request: true,
    })
    expect(visits[0]).toMatchObject({ can_confirm: false, can_request: false })
    expect(visits.map((v) => v.date)).toEqual(visits.map((v) => v.date).sort())
  })

  it('el detall posa les proves en ordre, amb la guia i l’edifici', () => {
    const visit = portalAs('P001').visit('2027-03-11')
    expect(visit).toMatchObject({ state: 'to_confirm', can_confirm: true, confirmed: null, request: null, buildings: ['A'] })
    expect(visit.steps.map((step) => [step.start.slice(11), step.guide.name])).toEqual([
      ['08:00', 'Constants i anàlisi de sang'],
      ['08:35', 'Visita de neurologia'],
      ['09:30', 'Revisió amb neurologia'],
      ['09:55', 'Tractament de l’estudi i observació'],
      ['12:00', 'Tancament de la visita'],
    ])
  })

  it('confirmar val per a tot el dia, queda al registre i no puja la versió de l’agenda', () => {
    const mock = both('P001')
    const version = mock.session().agenda_version
    const visit = mock.portal.confirm('2027-03-11')
    expect(visit).toMatchObject({ state: 'confirmed', can_confirm: false, confirmed: { by: 'P001', at: '2027-02-01T12:10' } })
    const day = mock.agenda().appointments.filter((item) => item.participant_id === 'P001' && item.start.startsWith('2027-03-11'))
    expect(day).toHaveLength(5)
    expect(day.every((item) => item.participant_confirmed?.by === 'P001' && item.status === 'confirmed')).toBe(true)
    expect(mock.participant('P001').appointments.filter((item) => item.participant_confirmed)).toHaveLength(5)
    expect(mock.audit()[0]).toMatchObject({ action: 'visit_confirmed', actor: 'P001', actor_kind: 'participant', affects: ['P001'] })
    expect(mock.session().agenda_version).toBe(version)
  })

  it('desfer la confirmació la deixa per confirmar', () => {
    const mock = both('P001')
    mock.portal.confirm('2027-03-11')
    expect(mock.portal.unconfirm('2027-03-11')).toMatchObject({ state: 'to_confirm', can_confirm: true, confirmed: null })
    expect(mock.audit()[0]).toMatchObject({ action: 'visit_unconfirmed', actor: 'P001' })
    expect(failure(() => mock.portal.unconfirm('2027-03-11')).status).toBe(422)
  })

  it('no es pot confirmar una visita en revisió, ja començada o que no existeix', () => {
    const portal = portalAs('P001')
    expect(failure(() => portal.confirm('2027-02-02')).status).toBe(422)
    expect(failure(() => portal.confirm('2027-02-01')).status).toBe(422)
    expect(failure(() => portal.confirm('2027-03-12')).status).toBe(404)
  })

  it('un participant sense cites no té cap visita', () => {
    expect(withPartialAgenda('P009', () => false, () => portalAs('P009')).visits()).toEqual({ stage: null, stages: [], visits: [] })
  })

  it('el familiar sense permís veu la visita, però no la pot confirmar ni canviar', () => {
    const portal = portalAs('FAM01')
    expect(portal.visit('2027-03-11')).toMatchObject({ state: 'to_confirm', can_confirm: false, can_request: false })
    expect(failure(() => portal.confirm('2027-03-11')).status).toBe(403)
    expect(failure(() => portal.unconfirm('2027-03-11')).status).toBe(403)
  })

  it('cadascú veu només les seves visites', () => {
    expect(failure(() => portalAs('P002').visit('2027-03-11')).status).toBe(404)
    expect(portalAs('P002').visits().visits[0]).toMatchObject({ date: '2027-02-03', state: 'change_requested', can_confirm: false })
  })

  it('no filtra dades internes', () => {
    for (const date of ['2027-02-01', '2027-02-02', '2027-03-11']) {
      expect(JSON.stringify(portalAs('P001').visit(date))).not.toMatch(/RM01|R07|INC-|resource|AE0|result/)
    }
  })

  it('totes les proves del protocol tenen guia, i sempre diu quan cal avisar', () => {
    const study = createMockApi({ userId: 'coordinacio' }).study('NEURO-RUTA-02')
    expect(Object.keys(study.participant_guide!)).toEqual(study.activities.map((activity) => activity.id))
    for (const guide of Object.values(study.participant_guide!)) {
      expect(guide.warn).toContain('Té febre o es troba malament.')
      expect(guide.fasting && guide.medication).toBeTruthy()
      expect(JSON.stringify(guide)).not.toMatch(/A\d\d|RM\b/)
    }
    expect(study.participant_guide!.A04!.bring.join(' ')).toMatch(/ulleres.*audiòfons/)
  })

  it('a les proves de memòria demana acompanyant només si en necessita', () => {
    const companion = (code: string) =>
      portalAs(code).visits().visits
        .flatMap((visit) => portalAs(code).visit(visit.date).steps)
        .find((step) => step.guide.name === 'Proves de memòria')!.guide.companion
    expect(companion('P002')).toBe('Ha de venir amb el seu acompanyant.')
    expect(companion('P001')).not.toBe('Ha de venir amb el seu acompanyant.')
  })
})

it('un estudi importat conserva la seva guia, i se’n comprova la forma', () => {
  const guide = { name: 'Test', what: 'Què és', before: [], bring: [], companion: 'No cal.', after: [] }
  const file = (participant_guide: unknown) => ({
    id: 'X', name: 'X', version: '1', participants: 1, rules: [],
    visits: [{ id: 'S', name: 'S', order: 0, day_min: 0, day_max: 1 }],
    activities: [{ id: 'A', name: 'Test llarg', short_name: 'Test', duration_min: 10, groups: ['NEU'] }],
    soa: { A: { S: 'X' } },
    participant_guide,
  })
  const read = (value: unknown) => createMockApi({ userId: 'coordinacio' }).importStudy(file(value))
  expect(read({ A: guide }).study.participant_guide).toEqual({ A: guide })
  expect(read(undefined).study.participant_guide).toBeUndefined()
  expect(read({ Z: guide }).errors.map((error) => error.path)).toContain('participant_guide.Z')
  expect(read({ A: { name: 'Test' } }).errors.map((error) => error.path)).toContain('participant_guide.A')
})

// ---------- Peticions, anul·lacions i avisos ----------

const W4 = '2027-03-11'
const newRequest = (change: Partial<NewPortalRequest> = {}): NewPortalRequest => ({
  visit_date: W4, kind: 'change_day', reason: 'other_appointment', note: '', preferences: { weekdays: [], part: 'any' }, ...change,
})
const REASON = 'Li va bé el dia nou'
const requestIncident = (mock: MockApi) => mock.incidents().find((item) => item.title.startsWith('P001 demana'))!
const approve = (mock: MockApi, id: string, alternative_id = 'ALT-A') =>
  mock.approve(id, { alternative_id, reason: REASON, agenda_version: mock.session().agenda_version })
const asPortal = <T>(mock: MockApi, portalId: string, work: () => T): T =>
  mock.runAs({ userId: null, portalId }, work).result

describe('alternatives de la setmana 4', () => {
  // Comprovació a part, amb les dades oficials: no fa servir cap regla de l'API simulada.
  const table = (file: string) => {
    // trim també treu la marca BOM del principi.
    const [head, ...rows] = readFileSync(`../data/neuro_ruta_02/${file}`, 'utf8').trim().split(/\r?\n/)
    const names = head!.split(',')
    return rows.map((row) => Object.fromEntries(row.split(',').map((value, index) => [names[index]!, value])))
  }
  const alternatives = requestW4 as Alternative[]

  it('caben a l’agenda i compleixen finestra, ordre, trasllat, marge i màxim diari', () => {
    const { appointments } = createMockApi({ userId: 'coordinacio' }).agenda({ from: '2027-01-01', to: '2027-12-31' })
    const calendar = table('calendaris_2027.csv')
    const resources = table('recursos.csv')
    const activities = table('activitats.csv')
    const me = table('participants.csv').find((item) => item.participant_id === 'P001')!
    const d0 = appointments.find((item) => item.id === 'P001-B-A09')!.start
    const window = table('visites.csv').find((item) => item.visit_id === 'W4')!

    expect(alternatives.map((item) => [item.priority, item.changes[0]!.after.start])).toEqual([
      ['earliest', '2027-03-15T08:30'], ['more_notice', '2027-03-16T08:05'],
    ])
    for (const { changes, checks, validated } of alternatives) {
      expect(validated).toBe(true)
      expect(checks.map((check) => check.rule)).toEqual(Array.from({ length: 12 }, (_, n) => `R${String(n + 1).padStart(2, '0')}`))
      expect(checks.every((check) => check.ok)).toBe(true)
      // Les proves obligatòries, en ordre i amb 5 minuts de trasllat dins l'edifici A.
      expect(changes.map((change) => change.activity_id)).toEqual(['A03', 'A02', 'A08', 'A09', 'A10'])
      changes.slice(1).forEach((change, index) => {
        expect(minutesBetween(changes[index]!.after.end, change.after.start)).toBeGreaterThanOrEqual(5)
      })
      const active = changes.reduce((total, { after }) => total + minutesBetween(after.start, after.end), 0)
      expect(active).toBeLessThanOrEqual(Number(me.max_min_actius_dia))

      for (const { activity_id, after, before } of changes) {
        const date = after.start.slice(0, 10)
        const offset = daysBetween(d0, after.start)
        expect(offset).toBeGreaterThanOrEqual(Number(window.dia_min))
        expect(offset).toBeLessThanOrEqual(Number(window.dia_max))
        const activity = activities.find((item) => item.activity_id === activity_id)!
        expect(minutesBetween(after.start, after.end)).toBe(Number(activity.durada_min))
        const free = table('disponibilitat_participants.csv').some(
          (item) =>
            item.participant_id === 'P001' && Number(item.dia_setmana_iso) === isoWeekday(after.start) &&
            `${date}T${item.inici}` <= after.start && after.end <= `${date}T${item.fi}`,
        )
        expect(free).toBe(true)

        const groups = after.resource_ids.map((id) => resources.find((item) => item.resource_id === id)!.group_id)
        expect(groups.join(';')).toBe(activity.grups_simultanis)
        const busyUntil = addMinutes(after.end, 10)
        for (const id of after.resource_ids) {
          expect(
            calendar.some(
              (slot) =>
                slot.resource_id === id && slot.status === 'FREE' &&
                `${slot.data}T${slot.inici}` <= after.start && busyUntil <= `${slot.data}T${slot.fi}`,
            ),
          ).toBe(true)
          // Les cinc cites es mouen juntes: entre elles també han de respectar el marge del recurs.
          const others = [
            ...appointments.filter((item) => !(item.participant_id === 'P001' && item.visit_id === 'W4')),
            ...changes.filter((item) => item.activity_id !== activity_id).map((item) => item.after),
          ].filter((item) => item.resource_ids.includes(id))
          expect(others.filter((item) => item.start < busyUntil && after.start < addMinutes(item.end, 10))).toEqual([])
        }
        const current = appointments.find((item) => item.id === `P001-W4-${activity_id}`)!
        expect(before).toEqual({ start: current.start, end: current.end, resource_ids: current.resource_ids })
      }
    }
  })
})

describe('peticions', () => {
  it('E10 sencer: confirma, demana, coordinació aprova i P001 rep la data nova', () => {
    const mock = both('P001')
    mock.portal.confirm(W4)
    const sent = mock.portal.createRequest(newRequest({ reason: 'companion', note: ' Millor al matí ' }))
    expect(sent).toMatchObject({
      status: 'sent', created_by: 'P001', created_at: '2027-02-01T12:10', note: 'Millor al matí', new_date: null, answer: null,
    })
    expect(mock.portal.visit(W4)).toMatchObject({ state: 'change_requested', can_request: false, can_confirm: false, request: sent })
    expect(mock.audit()[0]).toMatchObject({ action: 'change_requested', actor: 'P001', actor_kind: 'participant', validation: 'pending' })

    const summary = requestIncident(mock)
    expect(summary).toMatchObject({
      type: 'participant_request', urgency: 'pending_validation', title: 'P001 demana canviar la visita de l’11 de març',
      action: 'choose_alternative', affected_participants: ['P001'],
    })
    expect(mock.participant('P001').appointments.filter((item) => item.change_requested)).toHaveLength(5)
    const incident = mock.incident(summary.id)
    expect(incident.request).toEqual(sent)
    expect(incident.alternatives.map((item) => item.id)).toEqual(['ALT-A', 'ALT-B'])
    expect(incident.alternatives[0]!.metrics.confirmed_moved).toBe(5)
    expect(incident.alternatives[0]!.changes.every((change) => change.was_confirmed)).toBe(true)

    expect(approve(mock, summary.id).status).toBe('resolved')
    expect(mock.portal.visit('2027-03-15')).toMatchObject({ state: 'to_confirm', can_confirm: true, confirmed: null, arrival: '2027-03-15T08:15' })
    expect(failure(() => mock.portal.visit(W4)).status).toBe(404)
    expect(mock.portal.requests()).toMatchObject([{ id: sent.id, status: 'moved', new_date: '2027-03-15' }])
    expect(mock.portal.notices()[0]).toMatchObject({
      kind: 'moved', visit_date: '2027-03-15', previous_date: W4, read: false, sms: false, detail: 'Ha d’arribar a les 8.15.',
    })
    expect(mock.portal.notices().filter((item) => item.kind === 'moved')).toHaveLength(1)
    expect(mock.participant('P001').appointments.some((item) => item.change_requested)).toBe(false)
    expect(mock.incidents().some((item) => item.id === summary.id)).toBe(false)
    expect(mock.audit()[0]).toMatchObject({ action: 'alternative_approved', affects: ['P001'], impact: '5 cites mogudes: P001.' })
    expect(mock.audit().find((item) => item.action === 'change_requested')!.validation).toBe('approved')
    expect(mock.portal.confirm('2027-03-15').state).toBe('confirmed')
  })

  it('demanar un canvi no mou res ni fa caducar E01', () => {
    const mock = both('P001')
    const before = mock.agenda()
    mock.portal.createRequest(newRequest())
    const after = mock.agenda()
    expect(after.agenda_version).toBe(before.agenda_version)
    expect(after.appointments.map((item) => item.start)).toEqual(before.appointments.map((item) => item.start))
    expect(approve(mock, 'INC-E01').status).toBe('resolved')
  })

  it('la segona petició de la mateixa visita rep 409', () => {
    const mock = both('P001')
    mock.portal.createRequest(newRequest())
    expect(failure(() => mock.portal.createRequest(newRequest({ kind: 'cancel' })))).toMatchObject({ status: 409, code: 'already_decided' })
    expect(mock.portal.requests()).toHaveLength(1)
    // La de P002 ja ve oberta a les dades.
    expect(failure(() => portalAs('P002').createRequest(newRequest({ visit_date: '2027-02-03' }))).status).toBe(409)
  })

  it('una visita en revisió es pot demanar de canviar un sol cop', () => {
    const { portal } = both('P001')
    portal.createRequest(newRequest({ visit_date: '2027-02-02' }))
    expect(portal.visit('2027-02-02')).toMatchObject({ can_request: false, request: { status: 'sent' } })
    expect(failure(() => portal.createRequest(newRequest({ visit_date: '2027-02-02' }))).status).toBe(409)
  })

  it('aprovar E01 abans fa caducar la petició, i recalcular recupera les dues alternatives', () => {
    let time = 0
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', clock: () => time })
    mock.portal.createRequest(newRequest())
    const { id } = requestIncident(mock)
    approve(mock, 'INC-E01')
    expect(failure(() => approve(mock, id))).toMatchObject({ status: 409, code: 'agenda_changed' })
    mock.recalculate(id)
    time = CALCULATING_MS
    expect(mock.incident(id)).toMatchObject({ status: 'pending_decision', action: 'choose_alternative' })
    expect(mock.incident(id).alternatives).toHaveLength(2)
    expect(approve(mock, id, 'ALT-B').status).toBe('resolved')
    expect(mock.portal.visit('2027-03-16').state).toBe('to_confirm')
  })

  it('si només pot dimarts, queda una alternativa; si només pot divendres, cap', () => {
    const offered = (weekdays: number[]) => {
      const mock = both('P001')
      mock.portal.createRequest(newRequest({ preferences: { weekdays, part: 'early' } }))
      return mock.incident(requestIncident(mock).id)
    }
    expect(offered([2]).alternatives.map((item) => item.id)).toEqual(['ALT-B'])
    const none = offered([5])
    expect(none).toMatchObject({ status: 'pending_decision', alternatives: [], action: 'find_options' })
    expect(none.suggested_actions).toMatchObject([{ kind: 'ask_participant', applicable: true, title: 'Contactar amb P001' }])
  })

  it('sense alternatives segueix oberta encara que es torni a calcular', () => {
    let time = 0
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', clock: () => time })
    mock.portal.createRequest(newRequest({ preferences: { weekdays: [5], part: 'any' } }))
    const { id } = requestIncident(mock)
    mock.recalculate(id)
    time = CALCULATING_MS
    expect(mock.incident(id).status).toBe('pending_decision')
  })

  it('quan coordinació se n’encarrega, el participant ho veu', () => {
    const mock = both('P001')
    mock.portal.createRequest(newRequest({ kind: 'change_time' }))
    const incident = mock.incident(requestIncident(mock).id)
    expect(incident.title).toBe('P001 demana canviar l’hora de la visita de l’11 de març')
    expect(incident.alternatives).toEqual([])
    mock.takeAction(incident.id, { kind: 'ask_participant', note: null })
    expect(mock.portal.visit(W4).request!.status).toBe('in_review')
  })

  it('rebutjar avisa amb el motiu i deixa la visita on era', () => {
    const mock = both('P001')
    mock.portal.confirm(W4)
    mock.portal.createRequest(newRequest())
    mock.reject(requestIncident(mock).id, { reason: 'Cap altre dia lliure' })
    expect(mock.portal.visit(W4)).toMatchObject({
      state: 'to_confirm', can_request: true, request: { status: 'rejected', answer: 'Cap altre dia lliure', new_date: null },
    })
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'request_rejected', visit_date: W4, detail: 'Cap altre dia lliure' })
  })

  it('moure a mà totes les cites tanca la petició, amb un sol avís', () => {
    const mock = both('P001')
    mock.portal.createRequest(newRequest())
    const { id } = requestIncident(mock)
    const { changes } = mock.incident(id).alternatives[0]!
    for (const [index, change] of changes.entries()) {
      expect(mock.portal.requests()[0]!.status).toBe('sent')
      expect(mock.incidents().some((item) => item.id === id)).toBe(true)
      mock.move({
        appointment_id: `P001-W4-${change.activity_id}`, start: change.after.start, resource_ids: change.after.resource_ids,
        agenda_version: mock.session().agenda_version, reason: `Pas ${index + 1}`,
      })
    }
    expect(mock.portal.requests()[0]).toMatchObject({ status: 'moved', new_date: '2027-03-15' })
    expect(mock.incident(id)).toMatchObject({ status: 'resolved', decision: { by: 'Coordinació', alternative_id: null, reason: 'Pas 5' } })
    expect(mock.portal.notices().filter((item) => item.kind === 'moved')).toHaveLength(1)
  })

  it('una cita moguda a mà s’ha de tornar a confirmar', () => {
    const mock = both('P001')
    mock.portal.confirm(W4)
    mock.move({
      appointment_id: 'P001-W4-A10', start: '2027-03-11T12:30', resource_ids: ['NEU01', 'CON02'],
      agenda_version: mock.session().agenda_version, reason: REASON,
    })
    expect(mock.portal.visit(W4).state).toBe('to_confirm')
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'moved', visit_date: W4, previous_date: W4 })
  })

  it('si només canvia de dia una prova, l’avís diu quina i que la resta es manté', () => {
    const mock = both('P001')
    const own = () => mock.participant('P001').appointments
    const moveTo = (id: string, start: string, resource_ids: string[]) =>
      mock.move({ appointment_id: id, start, resource_ids, agenda_version: mock.session().agenda_version, reason: REASON })
    // Aquell dia només hi havia la ressonància: es mou tota la visita.
    const rm = own().find((item) => item.visit_id === 'S' && item.activity_id === 'A05')!
    moveTo(rm.id, '2027-02-09T08:00', rm.resource_ids)
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'moved', tests: null })

    const sameDay = own().filter((item) => item.start.startsWith('2027-02-05'))
    expect(sameDay.length).toBeGreaterThan(1)
    const last = sameDay.at(-1)!
    moveTo(last.id, '2027-02-10T13:00', last.resource_ids)
    const notice = mock.portal.notices().find((item) => item.kind === 'moved' && item.previous_date === '2027-02-05')!
    expect(text.notices.of(notice)).toMatchObject({
      title: expect.stringContaining(`${notice.tests}`) as string,
      detail: expect.stringContaining('La resta de la visita del 5 de febrer es manté.') as string,
    })
  })

  it('una visita passada, anul·lada o inexistent no es pot canviar', () => {
    const mock = both('P001')
    expect(failure(() => mock.portal.createRequest(newRequest({ visit_date: '2027-02-01' }))).status).toBe(422)
    expect(failure(() => mock.portal.createRequest(newRequest({ visit_date: '2027-03-12' }))).status).toBe(404)
    mock.portal.createRequest(newRequest({ kind: 'cancel', preferences: null }))
    mock.confirmCancellation(requestIncident(mock).id, { reason: REASON })
    expect(failure(() => mock.portal.createRequest(newRequest())).status).toBe(422)
  })

  it('rebutja una petició mal formada', () => {
    const { portal } = both('P001')
    for (const wrong of [
      {}, null, newRequest({ kind: 'x' as never }), newRequest({ reason: 'x' as never }), newRequest({ note: 3 as never }),
      newRequest({ preferences: { weekdays: [9], part: 'any' } }), newRequest({ preferences: { weekdays: 'dl' as never, part: 'any' } }),
      newRequest({ preferences: { weekdays: [], part: 'x' as never } }), newRequest({ preferences: null }), newRequest({ note: 'a'.repeat(501) }),
    ]) {
      expect(failure(() => portal.createRequest(wrong as NewPortalRequest)).status).toBe(422)
    }
    expect(portal.requests()).toEqual([])
  })

  it('el familiar sense permís veu la petició, però no en pot fer cap', () => {
    const mock = both('P001')
    mock.portal.createRequest(newRequest())
    asPortal(mock, 'FAM01', () => {
      expect(mock.portal.requests()).toHaveLength(1)
      expect(failure(() => mock.portal.createRequest(newRequest({ visit_date: '2027-02-02' }))).status).toBe(403)
    })
    expect(asPortal(mock, 'P003', () => mock.portal.requests())).toEqual([])
  })
})

describe('anul·lacions', () => {
  it('confirmar-la allibera els recursos i deixa les proves per programar', () => {
    const mock = both('P001')
    const version = mock.session().agenda_version
    mock.portal.confirm(W4)
    mock.portal.createRequest(newRequest({ kind: 'cancel', preferences: null }))
    const { id, title } = requestIncident(mock)
    expect(title).toBe('P001 demana anul·lar la visita de l’11 de març')
    expect(mock.confirmCancellation(id, { reason: 'Parlat amb P001' })).toMatchObject({
      status: 'resolved', decision: { by: 'Coordinació', alternative_id: null, reason: 'Parlat amb P001' }, request: { status: 'cancelled' },
    })
    const { appointments, visits } = mock.participant('P001')
    const week4 = appointments.filter((item) => item.visit_id === 'W4')
    expect(week4.every((item) => item.status === 'cancelled' && !item.change_requested && !item.participant_confirmed)).toBe(true)
    expect(visits.find((item) => item.visit_id === 'W4')!.status).toBe('pending')
    expect(mock.session().agenda_version).toBe(version + 1)
    // Una altra cita ja hi cap.
    expect(
      mock.checkMove({ appointment_id: 'P001-B-A03', start: '2027-03-11T08:00', resource_ids: ['INF02', 'BOX01'], agenda_version: version + 1 }).allowed,
    ).toBe(true)
    expect(mock.portal.visit(W4)).toMatchObject({ state: 'cancelled', can_request: false, can_confirm: false })
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'cancelled', visit_date: W4 })
    expect(mock.audit()[0]).toMatchObject({ action: 'visit_cancelled', reason: 'Parlat amb P001', affects: ['P001'], incident_id: id })
  })

  it('la de P002 també, i la PET que perd queda avisada', () => {
    const mock = both('P002')
    mock.confirmCancellation('INC-P002', { reason: REASON })
    expect(mock.portal.visit('2027-02-03').state).toBe('cancelled')
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'cancelled', visit_date: '2027-02-03' })
    expect(mock.participant('P002').visits[0]!.status).toBe('partial')
    expect(mock.participant('P002').situation).toBe('ok')
    const { resources, risks } = mock.capacity()
    const used = resources.flatMap((item) => item.weeks).flatMap((week) => week.used)
    expect(used.some((item) => item.participant_id === 'P002' && item.activity_id === 'A06')).toBe(false)
    expect(used.some((item) => item.participant_id === 'P002' && item.activity_id === 'A05')).toBe(true)
    expect(risks).toMatchObject([{ participant_id: 'P002', incident_id: null, actions: [] }])
    expect(risks[0]!.detail).not.toMatch(/Demana/)
  })

  it('no ofereix cap alternativa que mogui una cita anul·lada', () => {
    let time = 0
    const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001', clock: () => time })
    mock.portal.createRequest(newRequest({ visit_date: '2027-02-02', kind: 'cancel', preferences: null }))
    mock.confirmCancellation(requestIncident(mock).id, { reason: REASON })
    mock.recalculate('INC-E01')
    time = CALCULATING_MS
    expect(mock.incident('INC-E01')).toMatchObject({ status: 'no_solution', alternatives: [] })
    expect(mock.portal.visit('2027-02-02').state).toBe('cancelled')
  })

  it('només coordinació, amb motiu, i només si s’ha demanat', () => {
    const mock = both('P001')
    expect(failure(() => mock.confirmCancellation('INC-P002', { reason: ' ' })).status).toBe(422)
    expect(failure(() => mock.confirmCancellation('INC-E01', { reason: REASON })).status).toBe(422)
    mock.portal.createRequest(newRequest())
    expect(failure(() => mock.confirmCancellation(requestIncident(mock).id, { reason: REASON })).status).toBe(422)
    mock.login('direccio')
    expect(failure(() => mock.confirmCancellation('INC-P002', { reason: REASON })).status).toBe(403)
  })
})

describe('avisos', () => {
  const kinds = (mock: MockApi, portalId: string) =>
    asPortal(mock, portalId, () => mock.portal.notices().filter((item) => item.kind !== 'reminder').map((item) => item.kind))

  it('aprovar E01 avisa P001, P003 i P004', () => {
    const mock = both('P001')
    approve(mock, 'INC-E01')
    for (const id of ['P001', 'P003', 'P004', 'FAM01']) expect(kinds(mock, id)).toEqual(['moved'])
    for (const id of ['P002', 'P005']) expect(kinds(mock, id)).toEqual([])
    expect(mock.portal.notices().find((item) => item.kind === 'moved')).toMatchObject({
      visit_date: '2027-02-02', previous_date: '2027-02-02', detail: 'Ha d’arribar a les 7.45.',
    })
  })

  it('el recordatori de demà no porta SMS si la cita està en revisió, i el del dia 3 sí', () => {
    const reminders = portalAs('P001').notices().filter((item) => item.kind === 'reminder')
    expect(reminders.map((item) => [item.id, item.sms])).toEqual([
      ['REM-2027-02-02-1', false], ['REM-2027-02-05-7', true], ['REM-2027-02-03-7', true],
    ])
  })

  it('un cop confirmada, el recordatori ja no porta SMS', () => {
    const portal = portalAs('P001')
    portal.confirm('2027-02-03')
    expect(portal.notices().find((item) => item.id === 'REM-2027-02-03-7')!.sms).toBe(false)
  })

  it('cada compte té els seus avisos llegits', () => {
    const mock = both('P001')
    expect(mock.portal.readNotice('REM-2027-02-02-1')).toMatchObject({ read: true })
    expect(mock.portal.notices().find((item) => item.id === 'REM-2027-02-02-1')!.read).toBe(true)
    expect(asPortal(mock, 'FAM01', () => mock.portal.notices()).find((item) => item.id === 'REM-2027-02-02-1')!.read).toBe(false)
    expect(failure(() => mock.portal.readNotice('REM-2027-03-11-1')).status).toBe(404)
  })

  it('no en surt cap d’un altre participant ni cap dada interna', () => {
    const mock = both('P001')
    approve(mock, 'INC-E01')
    mock.portal.createRequest(newRequest())
    expect(JSON.stringify([mock.portal.notices(), mock.portal.requests()])).not.toMatch(/INC-|P003|RM01|avaria/)
  })
})

it('les rutes noves responen i queden al registre de canvis', () => {
  const mock = both('P001')
  const call = (method: ApiCall['method'], path: string, body: unknown = {}) =>
    dispatch(mock, { method, url: new URL(path, 'http://x'), body })
  const { revision } = mock.changes()
  expect(call('POST', '/api/portal/requests', newRequest({ kind: 'cancel', preferences: null }))).toMatchObject({ status: 200, body: { status: 'sent' } })
  expect(call('GET', '/api/portal/requests').body).toHaveLength(1)
  expect(call('GET', '/api/portal/notices').status).toBe(200)
  expect(call('POST', '/api/portal/notices/REM-2027-02-02-1/read')).toMatchObject({ status: 200, body: { read: true } })
  expect(call('POST', `/api/incidents/${requestIncident(mock).id}/confirm-cancellation`, { reason: REASON }).status).toBe(200)
  expect(mock.changes().revision).toBe(revision + 3)
})

describe('diari i consultes', () => {
  const fall = { topics: ['fall' as const], severity: 'severe' as const, text: 'He relliscat al bany' }
  const asUser = <T>(mock: MockApi, userId: string, work: () => T): T => mock.runAs({ userId, portalId: null }, work).result

  it('el que no està autoritzat no surt mai de l’API', () => {
    const portal = portalAs('P001')
    expect(portal.faq()).toHaveLength(14)
    expect(portal.documents()).toHaveLength(2)
    const hidden = [...portalJson.faq, ...portalJson.documents].filter((item) => item.authorized === null)
    expect(hidden).toHaveLength(2)
    const sent = JSON.stringify([portal.faq(), portal.documents()])
    for (const { id } of hidden) expect(sent).not.toContain(id)
    for (const { answer } of portal.faq()) expect(answer).toMatch(/^Text d’exemple\./)
    for (const { body } of portal.documents()) expect(body[0]).toMatch(/^Text d’exemple\./)
    expect(failure(() => createMockApi().portal.faq()).status).toBe(401)
  })

  it('el participant anota i pregunta, i ho veu amb el més nou primer', () => {
    const portal = portalAs('P001')
    const first = portal.addDiaryEntry({ topics: ['sleep', 'mood'], severity: 'mild', text: '' })
    expect(first).toMatchObject({ topics: ['sleep', 'mood'], at: '2027-02-01T12:10', reviewed: null })
    const second = portal.addDiaryEntry(fall)
    expect(portal.diary()).toEqual([second, first])
    const question = portal.ask({ text: ' Puc venir en taxi? ' })
    expect(question).toMatchObject({ text: 'Puc venir en taxi?', answer: null })
    expect(portal.questions()).toEqual([question])
  })

  it('rebutja text buit i de més de 1.000 caràcters, i desa l’HTML tal com és', () => {
    const portal = portalAs('P001')
    for (const text of ['', '   ', 'a'.repeat(1001), undefined as unknown as string]) {
      expect(failure(() => portal.ask({ text })).status).toBe(422)
      expect(failure(() => portal.addDiaryEntry({ ...fall, topics: ['other'], text })).status).toBe(422)
    }
    expect(failure(() => portal.addDiaryEntry({ ...fall, topics: [] })).status).toBe(422)
    expect(failure(() => portal.addDiaryEntry({ ...fall, topics: ['pes' as 'sleep'] })).status).toBe(422)
    expect(failure(() => portal.addDiaryEntry({ ...fall, severity: 'cap' as 'mild' })).status).toBe(422)
    expect(portal.questions()).toEqual([])
    expect(portal.diary()).toEqual([])
    expect(portal.ask({ text: '<b>hola</b>' }).text).toBe('<b>hola</b>')
    expect(portal.ask({ text: 'a'.repeat(1000) }).text).toHaveLength(1000)
  })

  it('el familiar rep 403 a diari i consultes', () => {
    const portal = portalAs('FAM01')
    for (const action of [
      () => portal.diary(), () => portal.questions(), () => portal.ask({ text: 'Hola' }), () => portal.addDiaryEntry(fall),
    ]) expect(failure(action)).toMatchObject({ status: 403, code: 'forbidden' })
    expect(portal.faq()).toHaveLength(14)
  })

  it('cadascú veu només el seu', () => {
    const mock = both('P001')
    mock.portal.addDiaryEntry(fall)
    mock.portal.ask({ text: 'Hola' })
    asPortal(mock, 'P002', () => {
      expect(mock.portal.diary()).toEqual([])
      expect(mock.portal.questions()).toEqual([])
    })
    expect(mock.participantMessages('P002')).toEqual([])
  })

  it('l’equip veu els pendents, els greus primer', () => {
    const mock = both('P001')
    mock.portal.ask({ text: 'Hola' })
    mock.portal.addDiaryEntry({ ...fall, severity: 'mild' })
    asPortal(mock, 'P003', () => mock.portal.addDiaryEntry(fall))
    expect(mock.pendingMessages()).toEqual([
      { participant_id: 'P003', diary: 1, questions: 0, shared: 0, severe: true },
      { participant_id: 'P001', diary: 1, questions: 1, shared: 0, severe: false },
    ])
    expect(mock.participantMessages('P001').map((item) => item.kind)).toEqual(['diary', 'question'])
  })

  it('contestar treu la consulta de pendents i avisa P001', () => {
    const mock = both('P001')
    const question = mock.portal.ask({ text: 'Puc venir en taxi?' })
    expect(failure(() => mock.replyMessage('P001', question.id, { text: ' ' })).status).toBe(422)
    const answer = { by: 'Neurologia 1', at: '2027-02-01T12:10', text: 'Sí, i tant.' }
    asUser(mock, 'neu01', () => mock.replyMessage('P001', question.id, { text: 'Sí, i tant.' }))
    expect(mock.portal.questions()[0]!.answer).toEqual(answer)
    expect(mock.pendingMessages()).toEqual([])
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'question_answered', visit_date: null, detail: null })
    // Els missatges són només del participant: els avisos, també.
    expect(asPortal(mock, 'FAM01', () => mock.portal.notices()).some((item) => item.kind === 'question_answered')).toBe(false)
    expect(failure(() => mock.replyMessage('P001', question.id, { text: 'Una altra' }))).toMatchObject({ status: 409 })
    expect(mock.portal.questions()[0]!.answer).toEqual(answer)
  })

  it('revisar una anotació avisa P001, i un missatge d’un altre participant no existeix', () => {
    const mock = both('P001')
    const entry = mock.portal.addDiaryEntry(fall)
    const question = mock.portal.ask({ text: 'Hola' })
    expect(failure(() => mock.reviewMessage('P002', entry.id)).status).toBe(404)
    expect(failure(() => mock.reviewMessage('P001', question.id)).status).toBe(404)
    expect(failure(() => mock.replyMessage('P001', entry.id, { text: 'Hola' })).status).toBe(404)
    expect(failure(() => mock.participantMessages('P099')).status).toBe(404)
    mock.reviewMessage('P001', entry.id)
    expect(mock.portal.diary()[0]!.reviewed).toEqual({ by: 'Coordinació', at: '2027-02-01T12:10' })
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'diary_reviewed' })
    expect(failure(() => mock.reviewMessage('P001', entry.id)).status).toBe(409)
  })

  it('direcció veu els missatges però no els pot contestar, i la responsable de secció no els veu', () => {
    const mock = both('P001')
    const question = mock.portal.ask({ text: 'Hola' })
    const entry = mock.portal.addDiaryEntry(fall)
    asUser(mock, 'direccio', () => {
      expect(mock.participantMessages('P001')).toHaveLength(2)
      expect(mock.pendingMessages()).toHaveLength(1)
      expect(failure(() => mock.replyMessage('P001', question.id, { text: 'Hola' })).status).toBe(403)
      expect(failure(() => mock.reviewMessage('P001', entry.id)).status).toBe(403)
    })
    asUser(mock, 'resp-nps', () => {
      expect(failure(() => mock.participantMessages('P001')).status).toBe(403)
      expect(failure(() => mock.pendingMessages()).status).toBe(403)
    })
  })

  it('el registre no copia el text del diari ni de les consultes', () => {
    const mock = both('P001')
    const entry = mock.portal.addDiaryEntry({ ...fall, topics: ['fall', 'new_medication'] })
    const question = mock.portal.ask({ text: 'PREGUNTA SECRETA' })
    mock.reviewMessage('P001', entry.id)
    mock.replyMessage('P001', question.id, { text: 'RESPOSTA SECRETA' })
    const own = mock.audit().slice(0, 4)
    expect(own.map((item) => [item.actor, item.actor_kind])).toEqual([
      ['Coordinació', 'person'], ['Coordinació', 'person'], ['P001', 'participant'], ['P001', 'participant'],
    ])
    expect(own.every((item) => item.affects.includes('P001'))).toBe(true)
    expect(JSON.stringify(own)).not.toMatch(/relliscat|SECRETA|fall|caiguda|medicació|greu|severe/i)
  })

  it('les rutes responen, i restablir la demo ho buida', () => {
    const mock = both('P001')
    const call = (method: ApiCall['method'], path: string, body: unknown = {}) =>
      dispatch(mock, { method, url: new URL(path, 'http://x'), body })
    const { revision } = mock.changes()
    const entry = call('POST', '/api/portal/diary', fall).body as { id: string }
    const question = call('POST', '/api/portal/questions', { text: 'Hola' }).body as { id: string }
    expect(call('POST', `/api/participants/P001/messages/${entry.id}/review`).status).toBe(200)
    expect(call('POST', `/api/participants/P001/messages/${question.id}/reply`, { text: 'Hola' }).status).toBe(200)
    expect(mock.changes().revision).toBe(revision + 4)
    for (const path of ['diary', 'questions', 'faq', 'documents']) expect(call('GET', `/api/portal/${path}`).status).toBe(200)
    expect(call('GET', '/api/participants/P001/messages').body).toHaveLength(2)
    expect(call('GET', '/api/messages/pending').body).toEqual([])
    mock.reset()
    expect(mock.portal.diary()).toEqual([])
  })
})

describe('família', () => {
  const family = (mock: MockApi) => mock.portal.family()
  const asRelative = <T>(mock: MockApi, work: () => T) => asPortal(mock, 'FAM01', work)
  const ALL = ['view_agenda', 'receive_reminders', 'manage_appointments'] as const

  it('P001 veu la seva filla, amb el codi i el que pot fer', () => {
    expect(family(both('P001')).relatives).toEqual([{
      id: 'FAM01', label: 'Filla de P001', relation: 'daughter', code: 'FAM01', name: 'Sandra', phone: '600 000 000', emergency: true,
      permissions: ['view_agenda', 'receive_reminders'], last_login: null,
    }])
    expect(family(both('P002'))).toEqual({ relatives: [], history: [] })
  })

  it('en donar el permís, la filla pot confirmar; en treure’l, rep 403 encara que cridi l’API', () => {
    const mock = both('P001')
    expect(asRelative(mock, () => failure(() => mock.portal.confirm('2027-03-11'))).status).toBe(403)
    mock.portal.setPermissions('FAM01', { permissions: [...ALL] })
    asRelative(mock, () => {
      expect(mock.portal.confirm('2027-03-11').confirmed).toMatchObject({ by: 'Filla de P001' })
    })
    mock.portal.setPermissions('FAM01', { permissions: ['view_agenda'] })
    asRelative(mock, () => {
      expect(failure(() => mock.portal.unconfirm('2027-03-11')).status).toBe(403)
      expect(failure(() => mock.portal.createRequest(newRequest())).status).toBe(403)
      expect(mock.portal.notices().some((item) => item.kind === 'reminder')).toBe(false)
      expect(mock.portal.session().permissions).toEqual(['view_agenda'])
    })
  })

  it('gestionar cites inclou veure l’agenda, i sense cap permís no la veu', () => {
    const mock = both('P001')
    mock.portal.setPermissions('FAM01', { permissions: ['manage_appointments'] })
    expect(family(mock).relatives[0]!.permissions).toEqual(['view_agenda', 'manage_appointments'])
    mock.portal.setPermissions('FAM01', { permissions: [] })
    asRelative(mock, () => {
      expect(mock.portal.session().permissions).toEqual([])
      expect(failure(() => mock.portal.visits()).status).toBe(403)
      expect(failure(() => mock.portal.visit('2027-03-11')).status).toBe(403)
      expect(failure(() => mock.portal.requests()).status).toBe(403)
      expect(mock.portal.notices()).toEqual([])
    })
    for (const permissions of [['cap'], 'view_agenda', undefined] as unknown as typeof ALL[number][][]) {
      expect(failure(() => mock.portal.setPermissions('FAM01', { permissions })).status).toBe(422)
    }
  })

  it('s’afegeix un familiar per la relació, amb un codi nou, i pot entrar', () => {
    const mock = both('P001')
    const { relatives } = mock.portal.addRelative({ relation: 'partner', permissions: ['view_agenda'] })
    expect(relatives.map((item) => [item.code, item.label])).toEqual([['FAM01', 'Filla de P001'], ['FAM02', 'Parella de P001']])
    const { identity } = mock.runAs({ userId: null, portalId: null }, () => mock.portal.login({ code: 'FAM02', password }))
    expect(identity.portalId).toBe('FAM02')
    expect(family(mock).relatives[1]!.last_login).toBe('2027-02-01T12:10')
    expect(failure(() => mock.portal.addRelative({ relation: 'amic' as 'other', permissions: [] })).status).toBe(422)
    // Un codi que s'ha tret no es torna a donar a una altra persona.
    mock.portal.removeRelative('FAM02')
    expect(mock.portal.addRelative({ relation: 'son', permissions: [] }).relatives[1]!.code).toBe('FAM03')
  })

  it('no es pot tocar un familiar d’un altre participant, ni el mateix participant', () => {
    const mock = both('P001')
    asPortal(mock, 'P002', () => {
      expect(failure(() => mock.portal.setPermissions('FAM01', { permissions: [] })).status).toBe(404)
      expect(failure(() => mock.portal.removeRelative('FAM01')).status).toBe(404)
    })
    expect(failure(() => mock.portal.setPermissions('P001', { permissions: [] })).status).toBe(404)
    expect(failure(() => mock.portal.removeRelative('P001')).status).toBe(404)
    expect(family(mock).relatives[0]!.permissions).toHaveLength(2)
  })

  it('en treure l’accés, la sessió oberta rep 401 i el codi ja no serveix', () => {
    const mock = both('P001')
    expect(asRelative(mock, () => mock.portal.session().label)).toBe('Filla de P001')
    expect(mock.portal.removeRelative('FAM01').relatives).toEqual([])
    expect(asRelative(mock, () => failure(() => mock.portal.session())).status).toBe(401)
    expect(asRelative(mock, () => failure(() => mock.portal.visits())).status).toBe(401)
    expect(failure(() => mock.portal.login({ code: 'FAM01', password })).status).toBe(401)
  })

  it('després de restablir la demo, un familiar afegit ha de tornar a entrar', () => {
    const mock = both('P001')
    mock.portal.addRelative({ relation: 'son', permissions: ['view_agenda'] })
    expect(asPortal(mock, 'FAM02', () => mock.portal.session().label)).toBe('Fill de P001')
    mock.reset()
    expect(asPortal(mock, 'FAM02', () => failure(() => mock.portal.session())).status).toBe(401)
    expect(asRelative(mock, () => mock.portal.session().label)).toBe('Filla de P001')
  })

  it('el familiar no pot cridar la seva API', () => {
    const portal = portalAs('FAM01')
    for (const action of [
      () => portal.family(), () => portal.addRelative({ relation: 'son', permissions: [] }),
      () => portal.setPermissions('FAM01', { permissions: [...ALL] }), () => portal.removeRelative('FAM01'),
    ]) expect(failure(action).status).toBe(403)
  })

  it('l’historial diu qui ha entrat, confirmat i canviat permisos, i només al seu participant', () => {
    const mock = both('P001')
    mock.runAs({ userId: null, portalId: null }, () => mock.portal.login({ code: 'FAM01', password }))
    mock.portal.setPermissions('FAM01', { permissions: ['manage_appointments'] })
    asRelative(mock, () => {
      mock.portal.confirm('2027-03-11')
      mock.portal.createRequest(newRequest())
    })
    mock.portal.addRelative({ relation: 'carer', permissions: [] })
    mock.portal.removeRelative('FAM02')
    expect(family(mock).history.map((item) => [item.actor, item.kind, item.detail])).toEqual([
      ['P001', 'relative_removed', 'Persona cuidadora de P001'],
      ['P001', 'relative_added', 'Persona cuidadora de P001: cap permís'],
      ['Filla de P001', 'request_sent', 'Visita de dijous 11 de març'],
      ['Filla de P001', 'visit_confirmed', 'Visita de dijous 11 de març'],
      ['P001', 'permissions_changed', 'Filla de P001: veure l’agenda i gestionar les cites'],
      ['Filla de P001', 'login', null],
    ])
    expect(asPortal(mock, 'P002', () => mock.portal.family().history)).toEqual([])
    // A la web professional també queda qui ha canviat l'accés.
    expect(mock.audit().filter((entry) => entry.action.startsWith('relative_')).map((entry) => entry.actor)).toEqual(['P001', 'P001', 'P001'])
  })

  it('les rutes responen', () => {
    const mock = both('P001')
    const call = (method: ApiCall['method'], path: string, body: unknown = {}) =>
      dispatch(mock, { method, url: new URL(path, 'http://x'), body })
    const { revision } = mock.changes()
    expect(call('GET', '/api/portal/relatives').body).toMatchObject({ relatives: [{ id: 'FAM01' }] })
    expect(call('POST', '/api/portal/relatives', { relation: 'son', permissions: [] }).status).toBe(200)
    expect(call('PUT', '/api/portal/relatives/FAM02', { permissions: ['view_agenda'] }).status).toBe(200)
    expect(call('DELETE', '/api/portal/relatives/FAM02').status).toBe(200)
    expect(mock.changes().revision).toBe(revision + 3)
  })
})

describe('documents, dispositius i estudi', () => {
  const report = { type: 'report' as const, center: 'CAP Guinardó', test_date: '2027-01-20', note: 'NOTA SECRETA', file_name: 'informe.pdf' }
  const watch = { type: 'watch' as const, model: 'Model X', origin: 'own' as const, since: '2026-12-01' }

  it('l’equip confirma el document i el dispositiu, i P001 rep els avisos', () => {
    const mock = both('P001')
    const document = mock.portal.addPatientDocument(report)
    const device = mock.portal.addDevice(watch)
    expect(document).toMatchObject({ ...report, reviewed: null })
    expect(mock.pendingMessages()).toEqual([{ participant_id: 'P001', diary: 0, questions: 0, shared: 2, severe: false }])
    mock.reviewMessage('P001', document.id)
    mock.reviewMessage('P001', device.id)
    expect(mock.pendingMessages()).toEqual([])
    expect(mock.portal.patientDocuments()[0]!.reviewed).toMatchObject({ by: 'Coordinació' })
    expect(mock.portal.devices()[0]!.reviewed).toMatchObject({ by: 'Coordinació' })
    expect(mock.portal.notices().map((item) => item.kind)).toEqual(expect.arrayContaining(['document_reviewed', 'device_accepted']))
    expect(JSON.stringify(mock.audit().slice(0, 4))).not.toMatch(/SECRETA|informe\.pdf|Model X/)
    expect(mock.portal.removeDevice(device.id)).toEqual([])
  })

  it('rebutja dades incompletes i dates futures', () => {
    const portal = portalAs('P001')
    for (const wrong of [{ center: ' ' }, { test_date: '2027-02-02' }, { file_name: '' }, { type: 'foto' as 'report' }]) {
      expect(failure(() => portal.addPatientDocument({ ...report, ...wrong })).status).toBe(422)
    }
    expect(failure(() => portal.addDevice({ ...watch, model: '' })).status).toBe(422)
    expect(failure(() => portal.addRelative({ relation: 'son', permissions: [], name: 'Pau', phone: 'abc' })).status).toBe(422)
  })

  it('un familiar rep 403 a tot, i un altre participant no en veu res', () => {
    const mock = both('P001')
    mock.portal.addPatientDocument(report)
    const { portal } = mock
    asPortal(mock, 'FAM01', () => {
      for (const action of [
        () => portal.patientDocuments(), () => portal.addPatientDocument(report), () => portal.medication(),
        () => portal.devices(), () => portal.addDevice(watch), () => portal.removeDevice('MIS-1'), () => portal.trials(),
      ]) expect(failure(action).status).toBe(403)
    })
    expect(asPortal(mock, 'P002', () => portal.patientDocuments())).toEqual([])
  })

  it('només hi ha un contacte d’emergència, i el seu nom no surt al registre', () => {
    const mock = both('P001')
    const { relatives } = mock.portal.addRelative({ relation: 'son', permissions: [], name: 'Quirze', phone: '600 000 000', emergency: true })
    expect(relatives.map((item) => item.emergency)).toEqual([false, true])
    expect(JSON.stringify(mock.audit()[0])).not.toMatch(/Quirze|600/)
  })

  it('anul·lar una sola prova deixa la resta de la visita', () => {
    const mock = both('P001')
    const [first] = mock.portal.visit('2027-03-11').steps
    mock.portal.createRequest({
      visit_date: '2027-03-11', kind: 'cancel', reason: 'ill', note: '', preferences: null, appointment_id: first!.id,
    })
    const incident = mock.incidents().find((item) => item.title.startsWith('P001'))!
    expect(incident.detail).toContain(`Només la prova «${first!.guide.name}»`)
    mock.confirmCancellation(incident.id, { reason: 'Parlat' })
    const visit = mock.portal.visit('2027-03-11')
    expect(visit.steps.map((step) => step.id)).not.toContain(first!.id)
    expect(visit.state).toBe('to_confirm')
    expect(mock.portal.notices()[0]).toMatchObject({ kind: 'cancelled', detail: first!.guide.name })
  })

  it('el codi de l’SMS serveix un sol cop', () => {
    const { portal } = createMockApi()
    const { example_code } = portal.smsCode({ code: 'p001' })
    expect(portal.login({ code: 'P001', password: example_code }).participant_id).toBe('P001')
    expect(failure(() => portal.login({ code: 'P001', password: example_code })).status).toBe(401)
  })
})
