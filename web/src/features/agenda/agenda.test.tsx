import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { routes } from '@/app/router'
import { createHandlers } from '@/mocks/handlers'
import { withPartialAgenda } from '@/mocks/partial-agenda'
import { createMockApi } from '@/mocks/state'

vi.mock('@/api/config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
afterAll(() => server.close())

function open(path: string, userId = 'coordinacio') {
  const mock = createMockApi({ userId })
  server.resetHandlers(...createHandlers(mock, () => 0))
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { mock, router }
}
const appointment = (name: string | RegExp) => screen.findByRole('button', { name })
const panel = () => screen.findByRole('complementary', { name: 'Detall de la cita' })
const RM = 'P001, ressonància, Dt. 2, de 9.00 a 9.50, en conflicte'

it('el dia ensenya recursos, conflicte i detall de la cita', async () => {
  const { router } = open('/agenda?dia=2027-02-02')
  expect(await screen.findByRole('heading', { level: 1, name: 'Agenda, dimarts 2 de febrer' })).toBeDefined()
  expect(
    await screen.findByText(
      '3 cites de ressonància no es poden fer: RM 1 no està disponible de 9.00 a 13.00 (avaria de l’equip).',
    ),
  ).toBeDefined()
  expect(await screen.findByRole('button', { name: /Dt. 2.*13 cites/ })).toBeDefined()
  expect(screen.getByText('Espais: 10 sales i boxes, cap conflicte')).toBeDefined()

  await userEvent.click(await appointment(RM))
  expect(router.state.location.search).toBe('?dia=2027-02-02&cita=AP002')
  const detail = within(await panel())
  expect(detail.getByText('Dt. 2 de febrer, de 9.00 a 9.50')).toBeDefined()
  expect(detail.getByText('Elegibilitat o autorització, dv. 5 de febrer, 10.15')).toBeDefined()
  expect(await detail.findByText('18 de gener')).toBeDefined()
  expect((await detail.findByRole('link', { name: 'Triar alternativa' })).getAttribute('href')).toBe('/imprevistos/INC-E01')

  await userEvent.click(screen.getByRole('button', { name: /^Dc. 3/ }))
  await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull())
})

it('sense D0 calculat ho diu en lloc d’inventar la finestra', async () => {
  withPartialAgenda('P003', (item) => item.visit_id === 'S', () => open('/agenda?dia=2027-02-02&cita=P003-S-A05'))
  expect(await screen.findByText('Encara no està calculada: falta la data de D0.')).toBeDefined()
})

it('la setmana obre el dia i agrupa per participant', async () => {
  const { router } = open('/agenda?vista=setmana')
  expect(await screen.findByRole('heading', { level: 1, name: 'Agenda, de l’1 al 5 de febrer' })).toBeDefined()
  const row = await screen.findByRole('row', { name: /^RM 1/ })
  expect(within(row).getAllByRole('button', { name: /ressonància/ })).toHaveLength(6)
  expect(within(row).getAllByText('Sense servei')).toHaveLength(3)

  await userEvent.click(screen.getByRole('button', { name: /^Agrupar/ }))
  await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Per pacient' }))
  expect(await screen.findByRole('rowheader', { name: /^P006/ })).toBeDefined()

  await userEvent.click(screen.getByRole('button', { name: /^Dj. 4/ }))
  expect(router.state.location.search).toBe('?per=participant&dia=2027-02-04')
})

it('moure a mà: comprova, demana motiu i ho registra', async () => {
  const { mock } = open('/agenda?dia=2027-02-02&cita=AP002')
  await userEvent.click(await screen.findByRole('button', { name: 'Moure a mà' }))
  const dialog = within(await screen.findByRole('dialog'))
  const submit = () => dialog.getByRole('button', { name: /^Moure i avisar/ }) as HTMLButtonElement
  expect(submit().disabled).toBe(true)

  fireEvent.change(dialog.getByLabelText('Hora d’inici'), { target: { value: '09:30' } })
  expect(await dialog.findByText('No es pot moure aquí')).toBeDefined()
  expect(submit().disabled).toBe(true)

  fireEvent.change(dialog.getByLabelText('Hora d’inici'), { target: { value: '08:00' } })
  expect(await dialog.findByText('Es pot moure. Comprovat: R07.')).toBeDefined()
  await userEvent.click(submit())
  expect(dialog.getByText('Escriu el motiu per poder moure la cita.')).toBeDefined()

  await userEvent.type(dialog.getByLabelText('Motiu del canvi, obligatori'), 'Abans de l’avaria')
  await userEvent.click(submit())
  expect(await screen.findByText('Cita moguda. El canvi és al registre.')).toBeDefined()
  expect(within(await panel()).getByText('Dt. 2 de febrer, de 8.00 a 8.50')).toBeDefined()
  expect(within(await panel()).queryByRole('link', { name: 'Triar alternativa' })).toBeNull()
  expect(mock.audit()[0]).toMatchObject({ action: 'appointment_moved', reason: 'Abans de l’avaria' })
})

it('moure a un altre dia porta la pantalla a aquell dia', async () => {
  const { router } = open('/agenda?dia=2027-02-02&cita=AP002')
  await userEvent.click(await screen.findByRole('button', { name: 'Moure a mà' }))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(dialog.getByLabelText('Dia'), { target: { value: '2027-02-09' } })
  fireEvent.change(dialog.getByLabelText('Hora d’inici'), { target: { value: '08:00' } })
  await userEvent.type(dialog.getByLabelText('Motiu del canvi, obligatori'), 'Avaria')
  await dialog.findByText('Es pot moure. Comprovat: R07.')
  await userEvent.click(dialog.getByRole('button', { name: /^Moure i avisar/ }))
  expect(await screen.findByText('Dt. 9 de febrer, de 8.00 a 8.50')).toBeDefined()
  expect(router.state.location.search).toBe('?dia=2027-02-09&cita=AP002')
  expect(screen.queryByText(/només hi ha cites de P001/)).toBeNull()
})

it('cada rol veu el que li toca i no pot moure', async () => {
  open('/agenda?dia=2027-02-02', 'resp-nps')
  await userEvent.click(await appointment(/^P003, proves de memòria/))
  expect(await panel()).toBeDefined()
  expect(screen.queryByText('RM 1')).toBeNull()
  expect(screen.getByText('Espais: 2 sales i boxes, cap conflicte')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Moure a mà' })).toBeNull()
  cleanup()

  open('/agenda', 'neu01')
  expect(await screen.findByRole('heading', { level: 1, name: 'Agenda, dilluns 15 de febrer' })).toBeDefined()
  expect(await screen.findByText('Neurologia 1', { selector: 'h2' })).toBeDefined()
  expect(screen.queryByText('Neurologia 2')).toBeNull()
})

it('una setmana sense calendari ho explica', async () => {
  open('/agenda?dia=2027-11-03')
  expect(await screen.findByText(/Encara no hi ha calendari publicat/)).toBeDefined()
})

it('el detall diu si el participant ha confirmat que vindrà i qui ho ha fet', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001' })
  mock.portal.confirm('2027-03-11')
  server.resetHandlers(...createHandlers(mock, () => 0))
  const router = createMemoryRouter(routes, { initialEntries: ['/agenda?dia=2027-03-11&cita=P001-W4-A03'] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  const detail = within(await panel())
  expect(detail.getByText('Confirmada pel participant')).toBeDefined()
  expect(detail.getByText('P001, dl. 1 de febrer, 12.10')).toBeDefined()
})
