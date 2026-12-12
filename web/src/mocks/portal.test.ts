import { describe, expect, it } from 'vitest'
import portalJson from './data/portal.json'
import { dispatch, type ApiCall } from './routes'
import { createMockApi, MockApiError, type MockApi } from './state'

const password = portalJson.password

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
