import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { routes } from '@/app/router'
import { createHandlers } from '@/mocks/handlers'
import { createMockApi, type MockApi } from '@/mocks/state'

vi.mock('@/api/config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
afterAll(() => server.close())

function open(path: string, portalId?: string, mock: MockApi = createMockApi({ portalId })) {
  server.resetHandlers(...createHandlers(mock, () => 0))
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { mock, router }
}
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const tabs = () => within(screen.getByRole('navigation')).getAllByRole('link').map((link) => link.textContent)

it('sense sessió, /pacient porta a /pacient/entrar i la web professional segueix a /entrar', async () => {
  const { router } = open('/pacient')
  expect(await button('Entrar')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient/entrar')
  cleanup()
  const professional = open('/agenda')
  expect(await button(/Coordinació/)).toBeDefined()
  expect(professional.router.state.location.pathname).toBe('/entrar')
})

it('P001 entra i veu la visita de demà en revisió, sense botó de confirmar', async () => {
  const { router } = open('/pacient/entrar')
  await userEvent.click(await button('P001'))
  expect(await screen.findByText('Demà, dimarts 2 de febrer')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient')
  expect(screen.getByText('Arribi a les 8.45')).toBeDefined()
  expect(screen.getByText('Ressonància del cervell')).toBeDefined()
  expect(screen.getByText('L’equip està revisant l’hora d’aquesta cita. L’avisarem.')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Confirmo/ })).toBeNull()
})

it('amb el codi o la contrasenya malament ho diu i no entra', async () => {
  const { router } = open('/pacient/entrar')
  await userEvent.type(await screen.findByLabelText('Codi'), 'P001')
  await userEvent.type(screen.getByLabelText('Contrasenya'), 'res')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  expect((await screen.findByRole('alert')).textContent).toBe('El codi o la contrasenya no són correctes.')
  expect(router.state.location.pathname).toBe('/pacient/entrar')
})

it('a Inici es confirma la propera visita amb un sol botó', async () => {
  const { mock } = open('/pacient', 'P005')
  await userEvent.click(await button('Confirmo que vindré'))
  expect(await screen.findByText('Ha confirmat que vindrà. L’esperem.')).toBeDefined()
  expect(mock.portal.visits().visits[0]!.state).toBe('confirmed')
})

it('de la llista s’arriba al detall, amb la preparació de cada prova', async () => {
  open('/pacient/visites', 'P001')
  expect(await screen.findByText('Visita 1 de 8 de l’estudi')).toBeDefined()
  expect(screen.getByRole('heading', { name: 'Març de 2027' })).toBeDefined()
  await userEvent.click(screen.getByRole('link', { name: /dijous 11 de març.*Per confirmar/ }))
  expect(await screen.findByRole('heading', { name: 'Dijous 11 de març' })).toBeDefined()
  expect(screen.getByText('Dia 1 d’1')).toBeDefined()
  const step = screen.getByText('Constants i anàlisi de sang').closest('details')!
  expect(step.open).toBe(false)
  await userEvent.click(within(step).getByText('Constants i anàlisi de sang'))
  expect(within(step).getByText('Roba amb mànigues fàcils d’apujar')).toBeDefined()
})

it('a la visita que ja ha començat no li diu a quina hora ha d’arribar', async () => {
  open('/pacient/visites/2027-02-01', 'P001')
  expect(await screen.findByText('Acabarà cap a les 12.45')).toBeDefined()
  expect(screen.queryByText(/Arribi/)).toBeNull()
  cleanup()
  open('/pacient/visites', 'P001')
  expect((await screen.findByRole('link', { name: /dilluns 1 de febrer/ })).textContent).not.toMatch(/Arribi/)
})

it('confirma l’11 de març des del detall i ho pot desfer', async () => {
  open('/pacient/visites/2027-03-11', 'P001')
  await userEvent.click(await button('Confirmo que vindré'))
  expect(await screen.findByText('Ha confirmat que vindrà. L’esperem.')).toBeDefined()
  await userEvent.click(await button('Desfer la confirmació'))
  expect(await button('Confirmo que vindré')).toBeDefined()
  expect(screen.getByText('Per confirmar')).toBeDefined()
})

it('si falla la xarxa, no surt confirmada i es pot reintentar', async () => {
  open('/pacient/visites/2027-03-11', 'P001')
  const confirm = await button('Confirmo que vindré')
  server.use(http.post('*/api/portal/visits/:date/confirm', () => HttpResponse.error(), { once: true }))
  await userEvent.click(confirm)
  expect((await screen.findByRole('alert')).textContent).toMatch(/No s’ha pogut enviar/)
  expect(screen.getByText('Per confirmar')).toBeDefined()
  expect(screen.queryByText(/Ha confirmat/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Confirmo que vindré' }))
  expect(await screen.findByText('Ha confirmat que vindrà. L’esperem.')).toBeDefined()
})

it('P009 llegeix que encara no té cap visita programada', async () => {
  open('/pacient', 'P009')
  expect(await screen.findByText('Encara no té cap visita programada. L’avisarem.')).toBeDefined()
})

it('el familiar no veu Diari ni el botó de confirmar, i sap quina agenda mira', async () => {
  open('/pacient/visites/2027-03-11', 'FAM01')
  expect(await screen.findByText('Per confirmar')).toBeDefined()
  expect(screen.getByText('Està veient l’agenda de P001')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Confirm/ })).toBeNull()
  expect(tabs()).not.toContain('Diari')
})

it('la pestanya actual està marcada i Trucar avisa que el telèfon és d’exemple', async () => {
  open('/pacient', 'P001')
  expect((await screen.findByRole('link', { name: 'Inici' })).getAttribute('aria-current')).toBe('page')
  expect(tabs()).toEqual(['Inici', 'Visites'])
  await userEvent.click(await button('Trucar'))
  const dialog = within(await screen.findByRole('dialog', { name: 'Unitat de Memòria' }))
  expect(dialog.getByText('Telèfon d’exemple: la demo no truca.')).toBeDefined()
})

it('en sortir torna a l’entrada i la sessió es tanca', async () => {
  const { mock, router } = open('/pacient', 'P001')
  await userEvent.click(await button('El seu compte, P001'))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sortir' }))
  expect(await button('Entrar')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient/entrar')
  expect(() => mock.portal.session()).toThrow()
})

it('un canvi de l’equip arriba a la pantalla oberta', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001' })
  const changes = vi.spyOn(mock, 'changes')
  open('/pacient', undefined, mock)
  expect(await screen.findByText('Arribi a les 8.45')).toBeDefined()
  await waitFor(() => expect(changes).toHaveBeenCalled())
  mock.approve('INC-E01', { alternative_id: 'ALT-A', reason: 'Avaria', agenda_version: 1 })
  mock.touch()
  expect(await screen.findByText('Arribi a les 7.45')).toBeDefined()
})
