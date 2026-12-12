import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { createHandlers } from '@/mocks/handlers'
import { createMockApi, type MockApi } from '@/mocks/state'
import { routes } from './router'

vi.mock('@/api/config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers(createMockApi(), () => 0)))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
})
afterAll(() => server.close())

function open(path: string, userId?: string, mock?: MockApi) {
  if (mock) server.resetHandlers(...createHandlers(mock, () => 0))
  else if (userId) server.resetHandlers(...createHandlers(createMockApi({ userId }), () => 0))
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}
const menu = async () =>
  within(await screen.findByRole('navigation')).getAllByRole('link').map((link) => link.textContent)

it('sense sessió porta a triar rol, i cada rol entra per la seva pantalla', async () => {
  const router = open('/agenda')
  await userEvent.click(await screen.findByRole('button', { name: /Neurologia 1/ }))
  expect(await menu()).toEqual(['El meu dia', 'Agenda', 'Participants'])
  expect(router.state.location.pathname).toBe('/el-meu-dia')
  expect(screen.getByText('Data simulada: dilluns 15 de febrer de 2027, 9.10')).toBeDefined()
})

it('coordinació veu el menú complet i les decisions pendents', async () => {
  open('/', 'coordinacio')
  expect(await menu()).toEqual([
    'Centre de control', 'Agenda', 'Imprevistos2, 2 decisions pendents', 'Participants', 'Capacitat', 'Estudis', 'Registre',
  ])
})

it('una pantalla fora del rol no s’obre', async () => {
  open('/estudis', 'resp-nps')
  expect(await screen.findByText('El teu rol no té accés a aquesta pantalla')).toBeDefined()
})

it('la cerca troba participants, recursos i cites amb el teclat', async () => {
  const router = open('/', 'coordinacio')
  await userEvent.type(await screen.findByRole('combobox'), 'p001 resso')
  expect((await screen.findAllByRole('option'))[0]!.textContent).toBe('P001, ressonànciaDt. 2, 9.00')
  await userEvent.keyboard('{Enter}')
  expect(router.state.location.search).toBe('?dia=2027-02-02&cita=AP002')
})

it('el menú de la demo simula E05 i canvia de rol', async () => {
  const router = open('/', 'coordinacio')
  await userEvent.click(await screen.findByRole('button', { name: /Menú de l’usuari/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: /E05/ }))
  expect(await screen.findByText(/3 decisions pendents/)).toBeDefined()
  expect(router.state.location.pathname).toBe('/imprevistos/INC-E05')

  await userEvent.click(screen.getByRole('button', { name: /Menú de l’usuari/ }))
  await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Direcció' }))
  expect(await screen.findByRole('button', { name: /^Direcció/ })).toBeDefined()
  expect(router.state.location.pathname).toBe('/')
})

it('el menú es plega, es recorda i els enllaços conserven el nom', async () => {
  open('/', 'coordinacio')
  await userEvent.click(await screen.findByRole('button', { name: 'Plegar el menú' }))
  expect(screen.getByRole('link', { name: 'Agenda' })).toBeDefined()
  cleanup()

  open('/', 'coordinacio')
  const expand = await screen.findByRole('button', { name: 'Desplegar el menú' })
  expect(expand.getAttribute('aria-expanded')).toBe('false')
  await userEvent.click(expand)
  expect(screen.getByRole('button', { name: 'Plegar el menú' })).toBeDefined()
})

it('la campana avisa del diari i les consultes, els greus primer, i en contestar es buida', async () => {
  const mock = createMockApi({ userId: 'neu01', portalId: 'P001' })
  const question = mock.portal.ask({ text: 'Puc venir en taxi?' })
  const entry = mock.portal.addDiaryEntry({ topics: ['sleep'], severity: 'mild', text: '' })
  const { result: severe } = mock.runAs({ userId: null, portalId: 'P003' }, () =>
    mock.portal.addDiaryEntry({ topics: ['fall'], severity: 'severe', text: '' }),
  )
  const router = open('/el-meu-dia', undefined, mock)
  await userEvent.click(await screen.findByRole('button', { name: 'Avisos, 2 oberts' }))
  const rows = within(await screen.findByRole('dialog', { name: 'Avisos' })).getAllByRole('link')
  expect(rows.map((row) => row.textContent)).toEqual([
    'GreuP003: 1 anotació nova', 'Diari, consultes i materialP001: 1 anotació i 1 consulta noves',
  ])
  await userEvent.click(rows[1]!)
  expect(router.state.location.pathname + router.state.location.search).toBe('/participants/P001?vista=missatges')
  cleanup()

  // Coordinació també els veu, amb els imprevistos.
  mock.login('coordinacio')
  open('/', undefined, mock)
  await userEvent.click(await screen.findByRole('button', { name: /^Avisos, \d+ oberts/ }))
  const all = within(await screen.findByRole('dialog', { name: 'Avisos' })).getAllByRole('link')
  expect(all[0]!.textContent).toBe('GreuP003: 1 anotació nova')
  expect(all.some((row) => row.textContent?.includes('P001: 1 anotació i 1 consulta noves'))).toBe(true)
  cleanup()

  mock.login('neu01')
  mock.reviewMessage('P001', entry.id)
  mock.replyMessage('P001', question.id, { text: 'Sí' })
  mock.reviewMessage('P003', severe.id)
  open('/el-meu-dia', undefined, mock)
  await userEvent.click(await screen.findByRole('button', { name: 'Avisos' }))
  expect(await screen.findByText('No tens cap avís.')).toBeDefined()
})
