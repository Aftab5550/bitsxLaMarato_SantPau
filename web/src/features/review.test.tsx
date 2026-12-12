import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { routes } from '@/app/router'
import { createHandlers } from '@/mocks/handlers'
import { createMockApi } from '@/mocks/state'

vi.mock('@/api/config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
beforeEach(() => server.resetHandlers())
afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
})
afterAll(() => server.close())

const handlers = (userId: string) => createHandlers(createMockApi({ userId }), () => 0)
function open(path: string) {
  const client = createQueryClient()
  // Els reintents automàtics triguen segons i aquí no es proven.
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  )
}

it.each([
  ['/agenda', '/api/agenda', 'coordinacio'],
  ['/imprevistos', '/api/incidents', 'coordinacio'],
  ['/imprevistos/INC-E01', '/api/incidents/:id', 'coordinacio'],
  ['/participants', '/api/participants', 'coordinacio'],
  ['/participants/P001', '/api/participants/:id', 'coordinacio'],
  ['/capacitat', '/api/capacity', 'coordinacio'],
  ['/estudis', '/api/studies', 'coordinacio'],
  ['/registre', '/api/audit', 'coordinacio'],
  ['/el-meu-dia', '/api/my-day', 'neu01'],
])('%s avisa si falla el servidor i es recupera en tornar-ho a provar', async (path, endpoint, userId) => {
  const working = handlers(userId)
  server.resetHandlers(
    http.get(`http://api.test${endpoint}`, () => HttpResponse.json({}, { status: 500 })),
    ...working,
  )
  open(path)
  expect((await screen.findByRole('alert')).textContent).toContain('No s’han pogut carregar les dades')
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

  server.resetHandlers(...working)
  await userEvent.click(screen.getByRole('button', { name: 'Tornar-ho a provar' }))
  await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
})

it('sense connexió mostra l’error en lloc de quedar-se carregant', async () => {
  onlineManager.setOnline(false)
  server.resetHandlers(http.get('http://api.test/*', () => HttpResponse.error()))
  open('/agenda')
  expect((await screen.findByRole('alert')).textContent).toContain('No s’ha pogut connectar amb el servidor.')
})

it('el focus entra al panell de la cita i torna a la cita amb Escape', async () => {
  server.resetHandlers(...handlers('coordinacio'))
  open('/agenda?dia=2027-02-02')
  const appointment = (await screen.findAllByRole('button', { name: /P001.*ressonància/i }))[0]!
  appointment.focus()
  await userEvent.keyboard('{Enter}')
  const panel = await screen.findByRole('complementary')
  expect(panel.contains(document.activeElement)).toBe(true)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('complementary')).toBeNull()
  expect(document.activeElement).toBe(appointment)
})

it('després d’aprovar, el focus passa al contingut', async () => {
  server.resetHandlers(...handlers('coordinacio'))
  open('/imprevistos/INC-E01')
  await userEvent.type(await screen.findByRole('textbox', { name: /Motiu/ }), 'Avaria{Enter}')
  await vi.waitFor(() => expect(screen.queryByRole('textbox', { name: /Motiu/ })).toBeNull())
  expect(document.activeElement?.id).toBe('contingut')
})
