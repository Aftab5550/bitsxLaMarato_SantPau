import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { routes } from '@/app/router'
import { ca } from '@/i18n/ca'
import { createHandlers } from '@/mocks/handlers'
import { createMockApi } from '@/mocks/state'
import studyFile from '../../../public/memo-pilot-01.json'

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
  const { container } = render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  const upload = (content: string, name = 'estudi.json') =>
    userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File([content], name))
  return { mock, router, upload }
}

it('ensenya els estudis i les proves del que es tria', async () => {
  open('/estudis')
  expect(await screen.findByText('10 pacients seleccionats')).toBeDefined()
  expect(screen.getByText('De febrer a setembre de 2027')).toBeDefined()
  const row = within(within(await screen.findByRole('table', { name: 'Proves de NEURO-RUTA 02' })).getByRole('row', { name: /^PET tau/ }))
  expect(row.getAllByText('Opcional')).toHaveLength(2)
  expect(screen.getByText(/Les 12 regles obligatòries \(R01 a R12\)/)).toBeDefined()

  await userEvent.click(screen.getByRole('button', { name: 'MEMO-PILOT 01, estudi d’exemple' }))
  expect(await screen.findByRole('table', { name: 'Proves de MEMO-PILOT 01' })).toBeDefined()
})

it('E11: es puja un estudi, es revisa i s’activa', async () => {
  const { mock, router, upload } = open('/estudis/importar?fitxer')
  await screen.findByRole('button', { name: 'Triar el fitxer' })
  await upload('{ no')
  expect(await screen.findByText('estudi.json no és un JSON vàlid.')).toBeDefined()

  await upload(JSON.stringify(studyFile), 'memo.json')
  expect(await screen.findByText('memo.json, versió 1.0')).toBeDefined()
  expect(screen.getByText('Format correcte. 3 visites, 6 proves i 6 participants, sense identificadors repetits.')).toBeDefined()
  expect(await screen.findByRole('heading', { name: 'Xoca amb NEURO-RUTA 02 a la PET' })).toBeDefined()
  expect(screen.getByText('No hi cap al febrer')).toBeDefined()

  await userEvent.click(screen.getByRole('button', { name: 'Activar amb inici al març' }))
  const dialog = within(await screen.findByRole('dialog'))
  const start = dialog.getByLabelText<HTMLInputElement>('Data d’inici')
  expect(start.value).toBe('2027-03-01')
  expect(dialog.getByText('Queda per confirmar: Neuropsicologia.')).toBeDefined()
  fireEvent.change(start, { target: { value: '2027-01-20' } })
  await userEvent.click(dialog.getByRole('button', { name: 'Activar l’estudi' }))
  expect(dialog.getByText('La data d’inici ja ha passat.')).toBeDefined()
  expect(mock.studies()[1]!.status).toBe('to_review')

  fireEvent.change(start, { target: { value: '2027-03-01' } })
  await userEvent.click(dialog.getByRole('button', { name: 'Activar l’estudi' }))
  expect(await screen.findByText(/MEMO-PILOT 01 activat, amb inici dilluns 1 de març/)).toBeDefined()
  expect(await screen.findByText('De març a juny de 2027')).toBeDefined()
  expect(screen.getByText('6 previstos')).toBeDefined()
  expect(router.state.location.state).toBeNull()
  expect(screen.queryByText('Continuar la revisió')).toBeNull()
})

it('un fitxer amb errors no es pot activar ni desar', async () => {
  const { upload } = open('/estudis/importar?fitxer')
  await screen.findByRole('button', { name: 'Triar el fitxer' })
  await upload(JSON.stringify({ ...studyFile, participants: 0 }))
  expect(await screen.findByText('1 error al fitxer')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Activar|Desar/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Canviar el fitxer' }))
  expect(await screen.findByRole('button', { name: 'Triar el fitxer' })).toBeDefined()
})

it('es continua una revisió i es desa com a esborrany', async () => {
  const { mock } = open('/estudis')
  await userEvent.click(await screen.findByRole('link', { name: 'Continuar la revisió de MEMO-PILOT 01' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Desar com a esborrany' }))
  expect(await screen.findByText('MEMO-PILOT 01 desat com a esborrany.')).toBeDefined()
  expect(await screen.findByText('Esborrany')).toBeDefined()
  expect(mock.studies()[1]!.status).toBe('draft')
})

it('direcció veu els estudis però no en pot importar', async () => {
  const { router } = open('/estudis', 'direccio')
  await screen.findByText('MEMO-PILOT 01, estudi d’exemple')
  expect(screen.queryByRole('link', { name: /Importar|Continuar/ })).toBeNull()
  await router.navigate('/estudis/importar')
  expect(await screen.findByText(ca.status.noAccessDetail)).toBeDefined()
})
