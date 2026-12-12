import { expect, it } from 'vitest'
import type { Session } from '@/api/contract'
import { dispatch, isApiPath, type ApiCall } from './routes'
import { createMockApi } from './state'

const get = (path: string): ApiCall => ({ method: 'GET', url: new URL(path, 'http://x'), body: {} })
const post = (path: string, body: unknown = {}): ApiCall => ({ method: 'POST', url: new URL(path, 'http://x'), body })

it('dos identitats alternades no es barregen', () => {
  const mock = createMockApi()
  const as = (userId: string) =>
    mock.runAs({ userId, portalId: null }, () => dispatch(mock, get('/api/session')).body as Session).result
  expect(as('coordinacio').user.role).toBe('coordinacio')
  expect(as('neu01').user.role).toBe('professional')
  expect(as('coordinacio').user.role).toBe('coordinacio')
})

it('sense identitat respon 401 i després d’un error no en queda cap', () => {
  const mock = createMockApi()
  expect(() =>
    mock.runAs({ userId: 'coordinacio', portalId: null }, () => {
      throw new Error('x')
    }),
  ).toThrow('x')
  expect(dispatch(mock, get('/api/session')).status).toBe(401)
})

it('runAs retorna la identitat nova després d’entrar i restaura la d’abans', () => {
  const mock = createMockApi()
  const login = post('/api/auth/login', { user_id: 'direccio' })
  expect(mock.runAs({ userId: null, portalId: null }, () => dispatch(mock, login)).identity.userId).toBe('direccio')
  expect(dispatch(mock, get('/api/session')).status).toBe(401)
})

it('la revisió puja amb un canvi correcte, però no en llegir ni si falla', () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  dispatch(mock, get('/api/incidents'))
  expect(mock.changes().revision).toBe(0)
  dispatch(mock, post('/api/participants/P009/review'))
  expect(mock.changes().revision).toBe(1)
  dispatch(mock, post('/api/participants/NO/review'))
  expect(mock.changes().revision).toBe(1)
})

it('entrar i comprovar un moviment no són canvis: si ho fossin, la web es tornaria a demanar les dades sense parar', () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  const move = { appointment_id: 'AP002', start: '2027-02-02T08:00', resource_ids: ['RM01'], agenda_version: 1 }
  const block = { resource_id: 'NPS01', start: '2027-02-09T08:00', end: '2027-02-09T09:00', reason: '' }
  expect(dispatch(mock, post('/api/appointments/check-move', move)).status).toBe(200)
  expect(dispatch(mock, post('/api/auth/login', { user_id: 'resp-nps' })).status).toBe(200)
  expect(dispatch(mock, post('/api/availability/blocks/preview', block)).status).toBe(200)
  expect(mock.changes().revision).toBe(0)
})

it('restablir les dades també compta com a canvi i la revisió no baixa', () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  dispatch(mock, post('/api/participants/P009/review'))
  dispatch(mock, post('/api/demo/reset'))
  expect(mock.changes().revision).toBe(2)
})

it('la revisió es pot llegir sense sessió', () =>
  expect(dispatch(createMockApi(), get('/api/changes'))).toEqual({ status: 200, body: { revision: 0 } }))

it('una ruta desconeguda respon 404', () => {
  expect(dispatch(createMockApi(), get('/api/res')).status).toBe(404)
  expect(dispatch(createMockApi(), get('/api/participants/%E0%A4%A')).status).toBe(404)
})

it('només és API el que penja de /api/', () => {
  expect(isApiPath('/api/session')).toBe(true)
  expect(isApiPath('/src/api/contract.ts')).toBe(false)
  expect(isApiPath('/pacient')).toBe(false)
})
