import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

function open(path: string, { userId = 'coordinacio', prepare }: { userId?: string; prepare?: (mock: MockApi) => void } = {}) {
  const mock = createMockApi({ userId })
  prepare?.(mock)
  server.resetHandlers(...createHandlers(mock, () => 0))
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { mock, router }
}
const heading = (name: string) => screen.findByRole('heading', { level: 1, name })
const button = (name: string | RegExp) => screen.findByRole('button', { name })

it('Centre de control: decisions, participants, cites d’avui i PET', async () => {
  open('/')
  await heading('Tens 2 decisions pendents')
  expect(await screen.findByText('La més urgent afecta les cites de demà a partir de les 9.00.')).toBeDefined()
  const first = await screen.findByRole('link', { name: 'Triar alternativa' })
  expect(first.getAttribute('href')).toBe('/imprevistos/INC-E01')

  const table = await screen.findByRole('table', { name: 'Participants' })
  const rows = within(table).getAllByRole('row').slice(1)
  // Primer les cites afectades, després la petició.
  expect(rows.slice(0, 4).map((row) => within(row).getByRole('link').textContent)).toEqual(['P001', 'P003', 'P004', 'P002'])
  expect(await screen.findByText('PET plena tot el febrer')).toBeDefined()
})

it('marcar com a revisat desa l’hora', async () => {
  open('/')
  const box = await screen.findByRole('checkbox', { name: 'Marcar P002 com a revisat' })
  await userEvent.click(box)
  expect(await screen.findByRole('checkbox', { name: /P002, revisat per Coordinació, 12.10/ })).toBeDefined()
  expect(await screen.findByText('10 en selecció, 4 revisats avui')).toBeDefined()
})

it('resol E01 i el canvi queda al registre', async () => {
  const { mock, router } = open('/imprevistos/INC-E01')
  expect(await screen.findAllByRole('radio')).toHaveLength(3)
  expect(screen.getByRole('heading', { name: 'Què canvia amb «Menys canvis»' })).toBeDefined()

  // Sense motiu no s'envia res i el focus va al camp.
  await userEvent.click(await button('Aprovar i avisar 3 participants'))
  const reason = screen.getByRole('textbox', { name: /Motiu del canvi/ })
  expect(document.activeElement).toBe(reason)
  expect(screen.getByText('Escriu el motiu per poder aprovar o rebutjar.')).toBeDefined()
  expect(mock.incident('INC-E01').status).toBe('pending_decision')

  await userEvent.click(screen.getByRole('radio', { name: /Més marge d’avís/ }))
  expect(screen.getByRole('heading', { name: 'Què canvia amb «Més marge d’avís»' })).toBeDefined()
  await userEvent.type(reason, 'Dona temps d’avisar tothom')
  await userEvent.click(await button(/Aprovar i avisar/))

  expect(await screen.findByText('Alternativa aprovada')).toBeDefined()
  expect(screen.queryByRole('textbox', { name: /Motiu/ })).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: 'Veure-ho al registre' }))

  expect(router.state.location.pathname).toBe('/registre')
  const detail = await screen.findByRole('complementary', { name: 'Detall del registre' })
  expect(await within(detail).findByText('Dona temps d’avisar tothom')).toBeDefined()
  expect(within(detail).getByText('Validat')).toBeDefined()
})

it('si l’agenda ha canviat, obliga a tornar a calcular', async () => {
  const { mock } = open('/imprevistos/INC-E01')
  await userEvent.type(await screen.findByRole('textbox', { name: /Motiu/ }), 'Motiu')
  const before = mock.agenda().agenda_version
  // Una altra persona bloqueja un recurs mentre la pantalla és oberta.
  mock.createBlock({ resource_id: 'RM01', start: '2027-02-12T08:00', end: '2027-02-12T09:00', reason: 'Manteniment' })
  expect(mock.agenda().agenda_version).toBeGreaterThan(before)
  await userEvent.click(await button(/Aprovar i avisar/))
  expect(await screen.findByText('L’agenda ha canviat des que es van calcular les alternatives')).toBeDefined()
  await userEvent.click(await button('Tornar a calcular'))
  expect(await screen.findByText('S’estan calculant les alternatives')).toBeDefined()
})

it('E05 explica per què no hi ha solució i deixa encarregar-se d’una acció', async () => {
  const { mock } = open('/imprevistos/INC-E05', { prepare: (api) => api.runScenario('E05') })
  expect(await screen.findByText('Les proves no caben en un sol dia')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Aprovar/ })).toBeNull()

  await userEvent.click(await button(/^Contactar amb/))
  const dialog = await screen.findByRole('dialog')
  await userEvent.type(within(dialog).getByRole('textbox'), 'Li truco avui')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar que me n’encarrego' }))
  expect(await screen.findByText('Coordinació, 12.10')).toBeDefined()
  expect(mock.incident('INC-E05').taken_actions[0]!.note).toBe('Li truco avui')
})

it('una petició es pot rebutjar amb motiu', async () => {
  open('/imprevistos/INC-P002')
  await userEvent.type(await screen.findByRole('textbox', { name: 'Motiu, obligatori' }), 'Finalment pot venir')
  await userEvent.click(await button('Rebutjar la petició'))
  expect(await screen.findByText('Proposta rebutjada')).toBeDefined()
})

it('direcció veu les alternatives però no decideix', async () => {
  open('/imprevistos/INC-E01', { userId: 'direccio' })
  expect(await screen.findAllByRole('radio')).toHaveLength(3)
  expect(screen.queryByRole('button', { name: /Aprovar|Rebutjar/ })).toBeNull()
})

it('un imprevist que no existeix mostra l’error', async () => {
  open('/imprevistos/INC-XXX')
  expect(await screen.findByRole('alert')).toBeDefined()
})

it('el registre filtra, conserva el focus i explica les pestanyes pendents', async () => {
  const { router } = open('/registre')
  const row = await button('RM 1 bloquejada dimarts 2, de 9.00 a 13.00')
  row.focus()
  await userEvent.keyboard('{Enter}')
  expect(router.state.location.search).toBe('?entrada=LOG-8')
  expect(document.activeElement?.textContent).toBe(row.textContent)
  expect(screen.getByRole('link', { name: 'Obrir l’imprevist' })).toBeDefined()

  await userEvent.click(await button(/^Participant: /))
  await userEvent.click(await screen.findByRole('menuitemradio', { name: 'P002' }))
  expect(await screen.findByText('4 cites')).toBeDefined()
  expect(screen.queryByText('Consentiment validat')).toBeNull()

  await userEvent.click(screen.getByRole('tab', { name: 'Accessos' }))
  expect(await screen.findByText('Encara sense dades')).toBeDefined()
})

it('coordinació confirma l’anul·lació de P002 amb un motiu', async () => {
  const { mock } = open('/imprevistos/INC-P002')
  expect(await screen.findByRole('link', { name: 'Obrir l’agenda' })).toBeDefined()
  await userEvent.click(await button('Confirmar l’anul·lació'))
  expect(screen.getByText('Escriu el motiu per poder decidir.')).toBeDefined()
  expect(mock.incident('INC-P002').status).toBe('pending_decision')
  await userEvent.type(screen.getByRole('textbox', { name: /Motiu/ }), 'Parlat amb P002')
  await userEvent.click(await button('Confirmar l’anul·lació'))
  expect(await screen.findByText('Anul·lació confirmada')).toBeDefined()
  expect(mock.participant('P002').appointments.filter((item) => item.status === 'cancelled')).toHaveLength(4)
})

it('una petició de canvi no ofereix anul·lar, i l’avís mínim es llegeix en dies', async () => {
  open('/imprevistos/INC-N1', {
    prepare: (api) =>
      api.runAs({ userId: null, portalId: 'P001' }, () => {
        api.portal.createRequest({
          visit_date: '2027-03-11', kind: 'change_day', reason: 'other', note: '', preferences: { weekdays: [], part: 'any' },
        })
      }),
  })
  expect((await screen.findAllByText('41 dies')).length).toBeGreaterThan(0)
  expect(screen.queryByRole('button', { name: 'Confirmar l’anul·lació' })).toBeNull()
})
