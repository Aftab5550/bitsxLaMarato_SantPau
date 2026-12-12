import { describe, expect, it } from 'vitest'
import portalJson from './data/portal.json'
import { dispatch, type ApiCall } from './routes'
import { createMockApi, MockApiError, type MockApi } from './state'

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
    expect(day.every((item) => item.participant_confirmed?.by === 'P001' && item.status === 'scheduled')).toBe(true)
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

  it('P009 no té cap visita', () => {
    expect(portalAs('P009').visits()).toEqual({ stage: null, visits: [] })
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
      expect(guide.before).toContain('Avisi’ns si té febre o es troba malament.')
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
