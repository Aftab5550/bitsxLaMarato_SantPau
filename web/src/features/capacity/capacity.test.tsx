import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { routes } from '@/app/router'
import { createHandlers } from '@/mocks/handlers'
import { createMockApi } from '@/mocks/state'

vi.mock('@/api/config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
afterAll(() => server.close())

function open(userId = 'coordinacio') {
  const mock = createMockApi({ userId })
  server.resetHandlers(...createHandlers(mock, () => 0))
  const router = createMemoryRouter(routes, { initialEntries: ['/capacitat'] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { mock, router }
}
const editButtons = async () => {
  await screen.findByRole('table', { name: 'Disponibilitat per secció' })
  return screen.queryAllByRole('button', { name: /^Editar franges/ }).map((item) => item.getAttribute('aria-label'))
}

it('ensenya forats sencers, qui està en risc i les seccions', async () => {
  const { mock } = open()
  expect(await screen.findByRole('heading', { level: 1, name: 'La PET no té cap forat lliure fins al 3 de març' })).toBeDefined()
  const pet = within(screen.getByRole('region', { name: 'Forats de PET 1 per setmana' }))
  expect(await pet.findByText('P003 tau')).toBeDefined()
  expect(pet.getAllByText('Lliure')).toHaveLength(11)
  expect(pet.getByText('Dimecres i divendres')).toBeDefined()
  expect(screen.getByText('P002 es quedaria sense PET')).toBeDefined()
  expect(await editButtons()).toHaveLength(5)

  // L'acció queda a l'imprevist de P002, el mateix que es veu a Resoldre.
  await userEvent.click(await screen.findByRole('button', { name: 'Buscar un intercanvi' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Registrar que me n’encarrego' }))
  expect(await screen.findByText('Coordinació, 12.10')).toBeDefined()
  expect(mock.incident('INC-P002').taken_actions).toHaveLength(1)

  await userEvent.click(await screen.findByRole('button', { name: 'Enviar recordatori' }))
  expect(await screen.findByText('Enviat a les 12.10')).toBeDefined()
})

it('E07: el responsable tanca una franja seva, veu les cites afectades i s’obre un imprevist', async () => {
  const { mock, router } = open('resp-nps')
  expect(await editButtons()).toEqual(['Editar franges de Neuropsicologia'])
  expect(screen.queryByRole('button', { name: /intercanvi|recordatori/ })).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: /^Editar franges/ }))
  const dialog = within(await screen.findByRole('dialog'))
  await dialog.findByRole('option', { name: 'Neuropsicologia 1' })
  expect(dialog.getAllByRole('option')).toHaveLength(2)

  fireEvent.change(dialog.getByLabelText('Dia'), { target: { value: '2027-02-02' } })
  fireEvent.change(dialog.getByLabelText('Des de les'), { target: { value: '13:00' } })
  fireEvent.change(dialog.getByLabelText('Fins a les'), { target: { value: '11:00' } })
  expect(await dialog.findByText('L’hora final ha de ser posterior a la inicial.')).toBeDefined()

  fireEvent.change(dialog.getByLabelText('Des de les'), { target: { value: '09:30' } })
  expect(await dialog.findByText('Cap cita afectada')).toBeDefined()
  fireEvent.change(dialog.getByLabelText('Fins a les'), { target: { value: '12:00' } })
  expect(await dialog.findByText('P003, proves de memòria, de 11.15 a 12.30')).toBeDefined()

  await userEvent.click(dialog.getByRole('button', { name: 'Tancar i obrir un imprevist' }))
  expect(dialog.getByText('Escriu el motiu per poder tancar la franja.')).toBeDefined()
  expect(mock.agenda().blocks).toHaveLength(1)

  await userEvent.type(dialog.getByLabelText('Motiu, obligatori'), 'Formació')
  await userEvent.click(dialog.getByRole('button', { name: 'Tancar i obrir un imprevist' }))
  expect(await screen.findByText(/Neuropsicologia 1: franja tancada dimarts 2 de febrer, de 9.30 a 12.00/)).toBeDefined()
  expect(await screen.findByText('Avui, 12.10')).toBeDefined()

  await userEvent.click(screen.getByRole('link', { name: 'Obrir l’imprevist' }))
  expect(router.state.location.pathname).toMatch(/^\/imprevistos\/INC-N/)
  expect(await screen.findByText('No hi ha cap alternativa calculada')).toBeDefined()
})

it('direcció només llegeix', async () => {
  open('direccio')
  expect(await editButtons()).toEqual([])
  expect(await screen.findByText('P002 es quedaria sense PET')).toBeDefined()
  expect(screen.queryByRole('button', { name: /intercanvi|recordatori/ })).toBeNull()
})
