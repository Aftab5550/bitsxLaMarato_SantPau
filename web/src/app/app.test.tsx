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

/** Omple l'accés simulat: correu, contrasenya i codi. */
async function enterAs(role: RegExp) {
  await userEvent.click(await screen.findByRole('button', { name: role }))
  const dialog = within(await screen.findByRole('dialog'))
  await userEvent.type(dialog.getByLabelText('Correu electrònic'), 'marta@hospital.cat')
  await userEvent.type(dialog.getByLabelText('Contrasenya'), 'curta')
  await userEvent.click(dialog.getByRole('button', { name: 'Continuar' }))
  expect(dialog.getByRole('alert').textContent).toContain('8 caràcters')
  await userEvent.type(dialog.getByLabelText('Contrasenya'), '-no-tant')
  await userEvent.click(dialog.getByRole('button', { name: 'Continuar' }))
  await userEvent.type(dialog.getByLabelText('Codi MFA (6 xifres)'), '123456')
  await userEvent.click(dialog.getByRole('button', { name: 'Verificar i entrar' }))
}

it('sense sessió porta a triar rol i demana correu, contrasenya i codi', async () => {
  const router = open('/agenda')
  await screen.findByRole('button', { name: /^Coordinació/ })
  await enterAs(/^Responsable Metge/)
  expect(await menu()).toEqual([
    'Centre de control', 'Agenda', 'Imprevistos2, 2 decisions pendents', 'Pacients', 'Capacitat', 'Registre', 'Xat',
  ])
  expect(router.state.location.pathname).toBe('/')
  expect(screen.getByText('Dr. Jordi Casals')).toBeDefined()
})

it('coordinació veu el menú complet i les decisions pendents', async () => {
  open('/', 'coordinacio')
  expect(await menu()).toEqual([
    'Centre de control', 'Agenda', 'Imprevistos2, 2 decisions pendents', 'Pacients', 'Gestió de metges', 'Capacitat',
    'Estudis', 'Registre', 'Xat',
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

it('des de l’entrada es restableixen les dades, amb confirmació', async () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  mock.reviewParticipant('P009')
  open('/entrar', undefined, mock)
  await userEvent.click(await screen.findByRole('button', { name: 'Restablir les dades de la demo' }))
  expect(mock.participant('P009').reviewed).not.toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /^Segur\?/ }))
  expect(await screen.findByText('Dades restablertes.')).toBeDefined()
  expect(mock.participant('P009').reviewed).toBeNull()
})

it('un professional entra i només té el seu dia, la seva agenda i els pacients', async () => {
  const router = open('/entrar')
  await enterAs(/^Neurologia 1/)
  expect(await menu()).toEqual(['El meu dia', 'Agenda', 'Pacients'])
  expect(router.state.location.pathname).toBe('/el-meu-dia')
})

it('des de l’entrada s’afegeix el cas sense solució', async () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  open('/entrar', undefined, mock)
  await userEvent.click(await screen.findByRole('button', { name: 'Afegir un cas sense solució' }))
  expect(await screen.findByText(/Cas afegit/)).toBeDefined()
  expect(mock.incident('INC-E05').status).toBe('no_solution')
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

it('el professional veu a la campana el diari i les consultes, els greus primer; coordinació, al Xat', async () => {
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

  // Coordinació no té campana: els veu al Xat, i cada un porta a la fitxa.
  mock.login('coordinacio')
  open('/chat', undefined, mock)
  const fromApp = await screen.findAllByRole('link', { name: /Des de l’app del pacient/ })
  expect(fromApp.map((row) => row.textContent)).toEqual([
    'P003 · Montserrat VidalDes de l’app del pacient · GreuP003: 1 anotació nova',
    'P001 · Maria PuigDes de l’app del pacientP001: 1 anotació i 1 consulta noves',
  ])
  expect(fromApp[1]!.getAttribute('href')).toBe('/participants/P001?vista=missatges')
  expect(screen.queryByRole('button', { name: /^Avisos/ })).toBeNull()
  cleanup()

  mock.login('neu01')
  mock.reviewMessage('P001', entry.id)
  mock.replyMessage('P001', question.id, { text: 'Sí' })
  mock.reviewMessage('P003', severe.id)
  open('/el-meu-dia', undefined, mock)
  await userEvent.click(await screen.findByRole('button', { name: 'Avisos' }))
  expect(await screen.findByText('No tens cap avís.')).toBeDefined()
})
