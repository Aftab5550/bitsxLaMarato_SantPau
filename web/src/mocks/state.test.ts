import { beforeEach, describe, expect, it } from 'vitest'
import studyFile from '../../public/memo-pilot-01.json'
import importPreview from './data/study-import-preview.json'
import { CALCULATING_MS, createMockApi, MockApiError, type MockApi } from './state'

const REASON = 'Avaria de RM 1'
let time = 0
let mock: MockApi

beforeEach(() => {
  time = 0
  mock = createMockApi({ userId: 'coordinacio', clock: () => time })
})

function failure(action: () => unknown) {
  try {
    action()
  } catch (error) {
    if (error instanceof MockApiError) return { status: error.status, code: error.body.code }
    throw error
  }
  throw new Error('S’esperava un error de l’API')
}

const approve = (overrides = {}) =>
  mock.approve('INC-E01', {
    alternative_id: 'ALT-A',
    reason: REASON,
    agenda_version: mock.session().agenda_version,
    ...overrides,
  })
const appointment = (id: string) => mock.agenda().appointments.find((item) => item.id === id)!

describe('dades inicials', () => {
  it('compta 2 decisions pendents tot i que la llista té 3 files, per urgència', () => {
    expect(mock.session().open_incidents).toBe(2)
    expect(mock.incidents().map((item) => item.id)).toEqual(['INC-E01', 'INC-P002', 'INC-E08'])
  })

  it('sense sessió respon 401', () => {
    expect(failure(() => createMockApi().session())).toEqual({ status: 401, code: 'unauthorized' })
  })
})

describe('aprovar una alternativa', () => {
  it('mou les cites, treu el conflicte i puja la versió', () => {
    const incident = approve()
    expect(incident.status).toBe('resolved')
    expect(incident.decision).toEqual({ by: 'Coordinació', at: '2027-02-01T12:10', alternative_id: 'ALT-A', reason: REASON })
    expect(appointment('AP002')).toMatchObject({ start: '2027-02-02T08:00', end: '2027-02-02T08:50', conflict: null })
    expect(appointment('P004-S-A05')).toMatchObject({ start: '2027-02-09T08:00', conflict: null })
    expect(appointment('P004-S-A05').result.expected_at).toBe('2027-02-10T08:00')
    expect(mock.session()).toMatchObject({ agenda_version: 2, open_incidents: 1 })
  })

  it('actualitza també la fitxa, la situació i la capacitat', () => {
    approve()
    const p001 = mock.participant('P001')
    expect(p001.situation).toBe('ok')
    expect(p001.next_appointment).toEqual({ start: '2027-02-02T08:00', activity_id: 'A05' })
    const weeks = mock.capacity().resources.find((item) => item.resource_id === 'RM01')!.weeks
    expect(weeks.slice(0, 2).map((week) => week.used.length)).toEqual([5, 3])
  })

  it('queda registrat amb el motiu', () => {
    approve()
    expect(mock.audit().some((item) => item.incident_id === 'INC-E01' && item.validation === 'pending')).toBe(false)
    expect(mock.audit()[0]).toMatchObject({
      actor: 'Coordinació',
      action: 'alternative_approved',
      reason: REASON,
      validation: 'approved',
      incident_id: 'INC-E01',
      affects: ['P001', 'P003', 'P004'],
    })
  })

  it('sense motiu respon 422 i no canvia res', () => {
    expect(failure(() => approve({ reason: '  ' }))).toEqual({ status: 422, code: 'invalid' })
    expect(mock.session()).toMatchObject({ agenda_version: 1, open_incidents: 2 })
    expect(appointment('AP002').start).toBe('2027-02-02T09:00')
  })

  it('amb una versió antiga respon 409, caduca i es pot recalcular', () => {
    expect(failure(() => approve({ agenda_version: 0 }))).toEqual({ status: 409, code: 'agenda_changed' })
    expect(mock.incident('INC-E01').status).toBe('expired')
    expect(appointment('AP002').start).toBe('2027-02-02T09:00')

    expect(mock.recalculate('INC-E01').status).toBe('calculating')
    time = CALCULATING_MS - 1
    expect(mock.incident('INC-E01').status).toBe('calculating')
    time = CALCULATING_MS
    expect(mock.incident('INC-E01')).toMatchObject({ status: 'pending_decision' })
    expect(mock.incident('INC-E01').alternatives).toHaveLength(3)
    expect(approve().status).toBe('resolved')
  })

  it('si ja està decidit respon 409 already_decided', () => {
    approve()
    expect(failure(() => approve())).toEqual({ status: 409, code: 'already_decided' })
  })

  it('només ho pot fer coordinació', () => {
    for (const id of ['resp-nps', 'neu01', 'direccio']) {
      mock.login(id)
      expect(failure(() => approve())).toEqual({ status: 403, code: 'forbidden' })
    }
  })
})

describe('rebutjar', () => {
  it('no canvia l’agenda i ho registra amb el motiu', () => {
    const before = mock.agenda()
    expect(mock.reject('INC-E01', { reason: REASON }).status).toBe('rejected')
    expect(mock.agenda()).toEqual(before)
    expect(mock.audit()[0]).toMatchObject({ action: 'alternatives_rejected', reason: REASON, validation: 'rejected' })
  })

  it('una petició rebutjada deixa la cita on era i el participant sense petició', () => {
    mock.reject('INC-P002', { reason: 'Parlat amb P002: pot venir' })
    expect(appointment('P002-S-A06')).toMatchObject({ start: '2027-02-03T11:30', change_requested: false })
    expect(mock.participant('P002').situation).toBe('ok')
  })

  it('sense motiu respon 422', () => {
    expect(failure(() => mock.reject('INC-E01', { reason: '' }))).toEqual({ status: 422, code: 'invalid' })
  })
})

it('l’agenda diu quina cita espera cada informe', () => {
  const find = (id: string) => mock.agenda().appointments.find((item) => item.id === id)!
  expect(find('AP002').needed_by).toEqual({ activity_id: 'A08', start: '2027-02-05T10:15' })
  expect(find('AP001').needed_by).toBeNull()
})

describe('accions sense alternativa', () => {
  it('registra qui ha començat l’acció sense tocar l’agenda ni tancar l’imprevist', () => {
    const before = mock.agenda()
    const incident = mock.takeAction('INC-P002', { kind: 'swap', note: ' Parlat amb P005 ' })
    expect(incident.status).toBe('pending_decision')
    expect(incident.taken_actions).toEqual([
      { kind: 'swap', by: 'Coordinació', at: '2027-02-01T12:10', note: 'Parlat amb P005' },
    ])
    expect(mock.agenda()).toEqual(before)
    expect(mock.audit()[0]).toMatchObject({ action: 'action_taken', incident_id: 'INC-P002' })
  })

  it('rebutja les que no s’han suggerit o no serveixen', () => {
    mock.runScenario('E05')
    for (const kind of ['extraordinary_slot', 'swap'] as const) {
      expect(failure(() => mock.takeAction('INC-E05', { kind, note: null }))).toEqual({ status: 422, code: 'invalid' })
    }
  })

  it('el recordatori guarda qui i quan', () => {
    expect(mock.remind('INC-E08').reminder).toEqual({ by: 'Coordinació', at: '2027-02-01T12:10' })
  })
})

describe('escenaris de la demo', () => {
  it('E05 afegeix un cas sense solució', () => {
    expect(mock.runScenario('E05').status).toBe('no_solution')
    expect(mock.session().open_incidents).toBe(3)
    mock.runScenario('E05')
    expect(mock.session().open_incidents).toBe(3)
  })

  it('E05 continua sense solució després de recalcular', () => {
    mock.runScenario('E05')
    mock.recalculate('INC-E05')
    time = CALCULATING_MS
    expect(mock.incident('INC-E05').status).toBe('no_solution')
  })

  it('E01 torna a l’estat sense decidir i es pot tornar a aprovar', () => {
    approve()
    expect(mock.runScenario('E01')).toMatchObject({ status: 'pending_decision', decision: null })
    expect(appointment('AP002')).toMatchObject({ start: '2027-02-02T09:00', status: 'confirmed' })
    expect(appointment('AP002').conflict?.incident_id).toBe('INC-E01')
    expect(mock.capacity().resources[1]!.weeks[0]!.used).toHaveLength(6)
    expect(approve().status).toBe('resolved')
  })

  it('els altres responen 422', () => {
    expect(failure(() => mock.runScenario('E03'))).toEqual({ status: 422, code: 'invalid' })
  })

  it('restablir torna al començament i manté l’usuari', () => {
    approve()
    expect(mock.reset()).toMatchObject({ agenda_version: 1, open_incidents: 2, user: { id: 'coordinacio' } })
    expect(mock.audit()).toHaveLength(9)
  })
})

describe('moure una cita', () => {
  const request = (start: string, appointment_id = 'P004-S-A05', resource_ids = ['RM01', 'RM_SALA']) => ({
    appointment_id,
    start,
    resource_ids,
    agenda_version: mock.session().agenda_version,
  })

  it('les cites sense conflicte de les dades passen la seva pròpia comprovació', () => {
    const movable = mock
      .agenda({ to: '2027-03-31' })
      .appointments.filter((item) => item.status === 'scheduled' && !item.conflict)
    expect(movable.length).toBeGreaterThan(30)
    const problems = movable.filter((item) => !mock.checkMove(request(item.start, item.id, item.resource_ids)).allowed)
    expect(problems.map((item) => item.id)).toEqual([])
  })

  it('accepta un forat lliure i rebutja bloquejos, solapaments i falta de marge', () => {
    expect(mock.checkMove(request('2027-02-09T08:00'))).toMatchObject({
      allowed: true,
      checks: [{ rule: 'R07', ok: true, message: null }],
    })
    expect(mock.checkMove(request('2027-02-02T11:00')).allowed).toBe(false) // avaria
    expect(mock.checkMove(request('2027-02-03T09:00')).allowed).toBe(false) // RM no treballa
    expect(mock.checkMove(request('2027-02-04T08:30')).affected_participants).toContain('P002') // solapament
    expect(mock.checkMove(request('2027-02-04T11:10')).allowed).toBe(false) // 5 min després de P006
    expect(mock.checkMove(request('2027-02-04T11:15')).allowed).toBe(true)
    expect(mock.checkMove(request('2027-02-04T13:00')).allowed).toBe(true) // acaba, amb marge, a les 14.00
    expect(mock.checkMove(request('2027-02-04T13:10')).allowed).toBe(false) // el marge surt de la franja
  })

  it('mou, registra i fa caducar les alternatives calculades abans', () => {
    mock.move({ ...request('2027-02-09T08:00'), reason: REASON })
    expect(appointment('P004-S-A05')).toMatchObject({ start: '2027-02-09T08:00', conflict: null })
    expect(mock.audit()[0]).toMatchObject({ action: 'appointment_moved', reason: REASON })
    expect(failure(() => approve())).toEqual({ status: 409, code: 'agenda_changed' })
  })

  it('no mou sense motiu, amb una versió antiga ni una cita feta', () => {
    expect(failure(() => mock.move({ ...request('2027-02-09T08:00'), reason: '' })).status).toBe(422)
    expect(failure(() => mock.checkMove({ ...request('2027-02-09T08:00'), agenda_version: 9 })).code).toBe('agenda_changed')
    expect(failure(() => mock.checkMove(request('2027-02-09T08:00', 'AP001'))).status).toBe(422)
  })
})

describe('tancar una franja', () => {
  const block = (resource_id: string, reason = 'Formació') => ({
    resource_id,
    start: '2027-02-02T11:00',
    end: '2027-02-02T13:00',
    reason,
  })

  it('el responsable només pot tancar recursos dels seus grups', () => {
    mock.login('resp-nps')
    expect(failure(() => mock.createBlock(block('RM01')))).toEqual({ status: 403, code: 'forbidden' })
    expect(mock.previewBlock(block('NPS01')).affected.map((item) => item.id)).toEqual(['P003-S-A04'])
    expect(mock.createBlock(block('NPS01')).resource_id).toBe('NPS01')
    expect(mock.availabilitySections().filter((item) => item.can_edit).map((item) => item.group)).toEqual(['NPS'])
  })

  it('deixa la cita on era, en conflicte, i obre un imprevist', () => {
    const { incident_id } = mock.createBlock(block('NPS01'))
    expect(appointment('P003-S-A04')).toMatchObject({ start: '2027-02-02T11:15', conflict: { incident_id } })
    expect(mock.session()).toMatchObject({ agenda_version: 2, open_incidents: 3 })
  })

  it('la capacitat compta forats sencers i baixa en tancar una franja', () => {
    const totals = (id: string) =>
      mock.capacity({ from: '2027-02-01' }).resources.find((item) => item.resource_id === id)!.weeks.map((week) => week.total_slots)
    expect(totals('PET01')).toEqual([4, 2, 4, 4, 2, 4, 4, 1])
    expect(totals('RM01')).toEqual([8, 8, 12, 12, 8, 12, 12, 8])

    // Queden 120 minuts lliures: hi cap la PET, però no el marge.
    mock.createBlock({ resource_id: 'PET01', start: '2027-03-03T08:00', end: '2027-03-03T10:00', reason: 'Calibratge' })
    expect(totals('PET01')[4]).toBe(1)
  })

  it('no es pot tancar una franja passada', () => {
    const past = { resource_id: 'NPS01', start: '2027-02-01T08:00', end: '2027-02-01T09:00', reason: 'Formació' }
    expect(failure(() => mock.previewBlock(past))).toEqual({ status: 422, code: 'invalid' })
  })

  it('en rebutjar la petició, P002 deixa d’estar en risc', () => {
    expect(mock.capacity().risks).toHaveLength(1)
    mock.reject('INC-P002', { reason: 'Finalment pot venir' })
    const { risks, resources } = mock.capacity()
    expect(risks).toEqual([])
    expect(resources.flatMap((item) => item.weeks).flatMap((week) => week.used).some((item) => item.at_risk)).toBe(false)
  })

  it('direcció i professionals no en poden tancar cap', () => {
    for (const id of ['direccio', 'neu01']) {
      mock.login(id)
      expect(failure(() => mock.createBlock(block('NPS01'))).status).toBe(403)
    }
  })
})

describe('el meu dia', () => {
  beforeEach(() => mock.login('neu01'))

  it('no es valida fins que s’indica l’estat d’AE01', () => {
    expect(failure(() => mock.validateForm('VF-1'))).toEqual({ status: 422, code: 'invalid' })
    const { adverse_events } = mock.myDay().form!
    const saved = mock.saveForm('VF-1', {
      adverse_events: adverse_events.map((item) =>
        item.record_id === 'AE01' ? { ...item, current_status: 'resolved' } : item,
      ),
    })
    expect(saved.missing).toEqual([])
    expect(mock.validateForm('VF-1').status).toBe('validated')
    expect(mock.myDay().today[0]).toMatchObject({ status: 'done', validated: { by: 'Neurologia 1', at: '2027-02-15T09:10' } })
    expect(mock.participant('P001').clinical_records.find((item) => item.id === 'AE01')!.status).toBe('closed')
  })

  it('un esdeveniment nou rep identificador i un desat anterior no l’esborra', () => {
    const { adverse_events: before } = mock.myDay().form!
    expect(mock.addAdverseEvent('VF-1', ' Mareig ').adverse_events.at(-1)).toEqual({
      record_id: 'AE03', text: 'Mareig', previous_status: null, current_status: 'active',
    })
    expect(mock.saveForm('VF-1', { adverse_events: before }).adverse_events).toHaveLength(3)
    expect(failure(() => mock.addAdverseEvent('VF-1', ' '))).toEqual({ status: 422, code: 'invalid' })
  })
})

describe('estudis i participants', () => {
  it('activar un estudi el passa a actiu', () => {
    const { import_id } = mock.importStudy(studyFile)
    expect(mock.activateStudy(import_id, { start: '2027-03-01' })).toMatchObject({
      status: 'active',
      period: { from: '2027-03-01', to: '2027-06-09' },
    })
    expect(mock.studies().map((item) => item.status)).toEqual(['active', 'active', 'active'])
    expect(() => mock.activateStudy(import_id, { start: '2027-03-01' })).toThrow('ja està actiu')
  })

  it('el fitxer d’exemple dona la mateixa revisió que les dades de la demo', () => {
    expect({ ...mock.importStudy(studyFile), import_id: 'IMP-1' }).toEqual(importPreview)
  })

  it('un esborrany es pot continuar i no és actiu', () => {
    const { import_id } = mock.importStudy({ ...studyFile, id: 'ALTRE-01', name: 'ALTRE 01', participants: 3 })
    expect(mock.saveStudyDraft(import_id)).toMatchObject({ id: 'ALTRE-01', status: 'draft', period: null })
    const preview = mock.studyImport('ALTRE-01')
    expect(preview.suggested_start).toBeNull()
    expect(preview.shared_resources.map((item) => item.fit)).toEqual(['unknown', 'unknown'])
    expect(() => mock.activateStudy(import_id, { start: '2027-01-31' })).toThrow('ja ha passat')
  })

  it('un fitxer amb errors diu on són i no es pot activar', () => {
    const broken = structuredClone(studyFile)
    broken.visits[1]!.id = 'INI'
    broken.visits[2]!.day_max = 10
    const { errors, import_id } = mock.importStudy(broken)
    expect(errors.map((item) => item.path)).toEqual(expect.arrayContaining(['visits[1].id', 'visits[2]', 'soa.A01.M1']))
    expect(() => mock.activateStudy(import_id, { start: '2027-03-01' })).toThrow('té errors')
    expect(mock.importStudy({ ...studyFile, id: 'NEURO-RUTA-02' }).errors).toEqual([
      { path: 'id', message: 'NEURO-RUTA-02 ja és un estudi actiu.' },
    ])
    expect(() => mock.importStudy({})).toThrow('format d’un estudi')
  })

  it('marcar com a revisat guarda qui i l’hora simulada', () => {
    expect(mock.reviewParticipant('P005').reviewed).toEqual({ by: 'Coordinació', at: '2027-02-01T12:10' })
    expect(mock.audit({ participant_id: 'P005' })[0]!.action).toBe('participant_reviewed')
  })
})

describe('cites noves i anul·lades des de l’agenda', () => {
  const live = (code: string) => mock.participant(code).appointments.filter((item) => item.status !== 'cancelled')
  const bookAgain = (item: ReturnType<typeof live>[number], overrides = {}) =>
    mock.create({
      study_id: item.study_id, participant_id: item.participant_id, visit_id: item.visit_id, activity_id: item.activity_id,
      start: item.start, resource_ids: item.resource_ids, modality: 'presencial', reason: 'Torna a poder venir', ...overrides,
    })

  it('anul·lar allibera el lloc, avisa el pacient i queda al registre; després es pot tornar a donar', () => {
    const target = live('P005').find((item) => item.activity_id === 'A02')!
    mock.cancel({ appointment_id: target.id, reason: 'Ha trucat: no pot venir' })
    expect(live('P005').some((item) => item.id === target.id)).toBe(false)
    expect(mock.audit()[0]).toMatchObject({ title: 'Cita de P005 anul·lada', reason: 'Ha trucat: no pot venir' })
    const { result: notices } = mock.runAs({ userId: null, portalId: 'P005' }, () => mock.portal.notices())
    expect(notices.length).toBeGreaterThan(0)

    bookAgain(target)
    expect(live('P005').find((item) => item.activity_id === 'A02' && item.visit_id === target.visit_id)).toMatchObject({
      start: target.start, end: target.end,
    })
    expect(mock.audit()[0]).toMatchObject({ title: 'Cita nova per a P005' })
  })

  it('no deixa duplicar una prova, ni posar-la on no toca', () => {
    const target = live('P005').find((item) => item.activity_id === 'A02')!
    expect(() => bookAgain(target)).toThrow('ja té cita')
    expect(() => bookAgain(target, { visit_id: 'B', activity_id: 'A06' })).toThrow('El protocol no preveu')
    expect(() => bookAgain(target, { study_id: 'NEURO-RUTA-01' })).toThrow('no participa')
    mock.cancel({ appointment_id: target.id, reason: REASON })
    expect(() => bookAgain(target, { start: '2027-01-29T09:00' })).toThrow('ja ha passat')
    const busy = live('P006')[0]!
    expect(() => bookAgain(target, { start: busy.start, resource_ids: busy.resource_ids })).toThrow()
  })
})

it('un professional només veu els pacients amb qui té cites', () => {
  mock.login('neu01')
  const own = mock.participants().map((item) => item.id)
  expect(own).toContain('P001')
  expect(own).not.toContain('P013')
  expect(failure(() => mock.participant('P013')).status).toBe(403)
  expect(mock.participant('P001').id).toBe('P001')
})
