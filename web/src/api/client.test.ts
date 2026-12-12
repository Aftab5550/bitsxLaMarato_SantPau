import { setupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHandlers } from '@/mocks/handlers'
import { createMockApi } from '@/mocks/state'
import { api, buildUrl } from './client'

vi.mock('./config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers(createMockApi(), () => 0)))
afterAll(() => server.close())

describe('client de l’API', () => {
  it('omple paràmetres i descarta filtres buits', () => {
    expect(buildUrl('/api/agenda', { query: { from: '2027-02-01', to: undefined } })).toBe(
      'http://api.test/api/agenda?from=2027-02-01',
    )
    expect(buildUrl('/api/incidents/:id', { params: { id: 'a/b' } })).toBe('http://api.test/api/incidents/a%2Fb')
  })

  it('el tipus exigeix els paràmetres i el cos de cada endpoint', () => {
    // Només es comprova amb tsc: no s'ha d'executar.
    const wrong = () => {
      // @ts-expect-error falta l'id
      void api.get('/api/incidents/:id')
      // @ts-expect-error falta el motiu
      void api.post('/api/incidents/:id/reject', { params: { id: 'x' }, body: {} })
      // @ts-expect-error aquest filtre no existeix
      void api.get('/api/agenda', { query: { dia: 'x' } })
      // @ts-expect-error aquesta ruta no existeix
      void api.get('/api/res')
    }
    expect(wrong).toBeTypeOf('function')
  })

  it('converteix els errors del contracte', async () => {
    await expect(api.get('/api/session')).rejects.toMatchObject({ status: 401, code: 'unauthorized' })
    await api.post('/api/auth/login', { body: { user_id: 'coordinacio' } })
    await expect(
      api.post('/api/incidents/:id/approve', {
        params: { id: 'INC-E01' },
        body: { alternative_id: 'ALT-A', reason: 'Avaria', agenda_version: 0 },
      }),
    ).rejects.toMatchObject({ status: 409, code: 'agenda_changed', agendaVersion: 1 })
  })
})

describe('flux complet d’E01 per HTTP', () => {
  it('entrar, triar una alternativa, aprovar-la i veure-la a l’agenda i al registre', async () => {
    const session = await api.post('/api/auth/login', { body: { user_id: 'coordinacio' } })
    expect(session.open_incidents).toBe(2)

    const [first] = await api.get('/api/incidents')
    const incident = await api.get('/api/incidents/:id', { params: { id: first!.id } })
    expect(incident.alternatives).toHaveLength(3)
    const chosen = incident.alternatives[0]!

    const approved = await api.post('/api/incidents/:id/approve', {
      params: { id: incident.id },
      body: { alternative_id: chosen.id, reason: 'Avaria de RM 1', agenda_version: session.agenda_version },
    })
    expect(approved).toMatchObject({ status: 'resolved', decision: { alternative_id: chosen.id } })

    const agenda = await api.get('/api/agenda', { query: { from: '2027-02-01', to: '2027-02-12' } })
    for (const change of chosen.changes) {
      expect(
        agenda.appointments.find(
          (item) => item.participant_id === change.participant_id && item.activity_id === change.activity_id,
        ),
      ).toMatchObject({ start: change.after.start, conflict: null })
    }
    expect(await api.get('/api/session')).toMatchObject({ agenda_version: 2, open_incidents: 1 })
    expect((await api.get('/api/incidents')).map((item) => item.id)).not.toContain('INC-E01')
    expect((await api.get('/api/audit'))[0]).toMatchObject({ incident_id: 'INC-E01', reason: 'Avaria de RM 1' })
  })
})
