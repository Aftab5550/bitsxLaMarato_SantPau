import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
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

it('la llista de participants es filtra i porta a la fitxa', async () => {
  const { router } = withPartialAgenda('P002', (item) => item.visit_id === 'S', () =>
    open('/participants?situacio=change_requested'),
  )
  expect(await screen.findByText('1 de 10 participants')).toBeDefined()
  await userEvent.click(screen.getByRole('link', { name: 'P002' }))
  expect(router.state.location.pathname).toBe('/participants/P002')
  expect(await screen.findByText('Demana anul·lar 4 cites')).toBeDefined()
  expect(screen.getByText('Encara no hi ha línia temporal')).toBeDefined()
})

it('la fitxa ensenya la visita actual, el que falta i les altres pestanyes', async () => {
  open('/participants/P001')
  expect(await screen.findByText('1 cita en conflicte')).toBeDefined()
  expect(screen.getByText('15 de febrer (possible del 13 al 18 de febrer)')).toBeDefined()
  expect(screen.getByText('3 de 9 proves fetes. Finestra del 18 de gener al 14 de febrer.')).toBeDefined()
  const visit = within(screen.getByRole('table', { name: 'Visita de selecció' }))
  expect(visit.getByRole('row', { name: /Constants i analítica.*Infermeria 2, avui 10.06.*Previst dc. 3, 8.00.*Feta/ })).toBeDefined()
  // La confirmació de la cita no és la validació de la prova.
  expect(visit.getByRole('row', { name: /Ressonància.*Pendent.*En conflicte/ })).toBeDefined()
  expect(visit.getByRole('row', { name: /Elegibilitat.*Espera 3 informes/ })).toBeDefined()

  await userEvent.click(screen.getByRole('tab', { name: 'Avisos i peticions' }))
  expect(await screen.findByRole('link', { name: 'Triar alternativa' })).toBeDefined()
  await userEvent.click(screen.getByRole('tab', { name: 'Registre clínic' }))
  expect(await screen.findByRole('row', { name: /AE01.*Actiu/ })).toBeDefined()
})

it('sense totes les cites, la visita diu què falta per programar', async () => {
  const done = ['A01', 'A02', 'A03', 'A04', 'A05']
  withPartialAgenda('P005', (item) => item.visit_id === 'S' && done.includes(item.activity_id), () => open('/participants/P005'))
  expect(await screen.findByText('0 de 8 proves fetes. Finestra sense calcular.')).toBeDefined()
  expect(screen.getAllByText('Per programar')).toHaveLength(3)
})

it('el professional no veu pestanyes que no pot obrir', async () => {
  open('/participants/P001', 'neu01')
  await screen.findByRole('tab', { name: 'Visites' })
  expect(screen.getAllByRole('tab').map((item) => item.textContent)).toEqual(['Visites', 'Resultats i tasques', 'Registre clínic'])
})

it('E12: la visita no es valida fins que es revisa AE01', async () => {
  const { mock } = open('/el-meu-dia', 'neu01')
  expect(await screen.findByRole('heading', { name: 'Visita basal de P001, neurologia' })).toBeDefined()
  expect(screen.getByText('1 cita avui i 1 demà, totes dues amb P001.')).toBeDefined()
  expect(screen.getByText('Falta indicar com està AE01 per poder validar')).toBeDefined()
  const validate = screen.getByRole<HTMLButtonElement>('button', { name: 'Validar la visita' })
  expect(validate.disabled).toBe(true)

  // Desa sol, i l'API diu què falta.
  const clinical = screen.getByRole('textbox', { name: 'Situació clínica' })
  await userEvent.clear(clinical)
  expect(await screen.findByText('Falta indicar com està AE01 i omplir situació clínica per poder validar')).toBeDefined()
  await userEvent.type(clinical, 'Estable.')

  await userEvent.click(screen.getByRole('button', { name: 'Afegir un esdeveniment' }))
  await userEvent.type(await screen.findByLabelText('Què ha passat'), 'Mareig')
  await userEvent.click(screen.getByRole('button', { name: 'Afegir' }))
  expect(await screen.findByText('AE03, mareig')).toBeDefined()

  await userEvent.click(within(screen.getByLabelText('Com està AE01')).getByText('Resolt'))
  expect(await screen.findByText('Tot a punt per validar')).toBeDefined()
  await userEvent.click(validate)
  expect(await screen.findByText('Visita validada per Neurologia 1 a les 9.10. Ja no es pot canviar.')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Validar la visita' })).toBeNull()

  const records = mock.participant('P001').clinical_records
  expect(records.find((item) => item.id === 'AE01')!.status).toBe('closed')
  expect(records.find((item) => item.id === 'AE03')!.text).toBe('Mareig')
  expect(mock.myDay().form!.values.clinical_status).toBe('Estable.')
})

it('el que s’ha escrit es desa encara que se surti de la pantalla de seguida', async () => {
  const { mock, router } = open('/el-meu-dia', 'neu01')
  await userEvent.type(await screen.findByRole('textbox', { name: 'Observacions' }), 'Nota')
  await router.navigate('/participants')
  await waitFor(() => expect(mock.myDay().form!.values.notes).toBe('Nota'))
})
