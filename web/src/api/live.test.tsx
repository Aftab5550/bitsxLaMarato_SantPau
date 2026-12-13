import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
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

/** Obre la pantalla i espera la primera lectura de la revisió: els canvis posteriors són «d'un altre aparell». */
async function open(path: string, userId: string) {
  const mock = createMockApi({ userId })
  const changes = vi.spyOn(mock, 'changes')
  server.resetHandlers(...createHandlers(mock, () => 0))
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(changes).toHaveBeenCalled())
  return { mock, changes }
}

it('un canvi fet des d’un altre aparell apareix sense recarregar', async () => {
  const { mock } = await open('/participants', 'coordinacio')
  const pending = await screen.findByRole('checkbox', { name: /P009/ })
  expect(pending.getAttribute('aria-checked')).toBe('false')
  mock.reviewParticipant('P009')
  mock.touch()
  expect(await screen.findByRole('checkbox', { name: /^P009, revisat per Coordinació/ }, { timeout: 3000 })).toBeDefined()
})

it('si no canvia res, no torna a demanar les dades', async () => {
  const { mock, changes } = await open('/participants', 'coordinacio')
  await screen.findByRole('checkbox', { name: /P009/ })
  const participants = vi.spyOn(mock, 'participants')
  await waitFor(() => expect(changes.mock.calls.length).toBeGreaterThanOrEqual(2))
  expect(participants).not.toHaveBeenCalled()
})

it('si es perd la connexió, la pantalla es manté i es posa al dia en tornar', async () => {
  const { mock } = await open('/participants', 'coordinacio')
  await screen.findByRole('checkbox', { name: /P009/ })
  let failures = 0
  server.use(
    http.get('*/api/changes', () => {
      failures += 1
      return HttpResponse.error()
    }),
  )
  await waitFor(() => expect(failures).toBeGreaterThan(0))
  expect(screen.getByRole('checkbox', { name: /P009/ })).toBeDefined()
  mock.reviewParticipant('P009')
  mock.touch()
  server.resetHandlers(...createHandlers(mock, () => 0))
  expect(await screen.findByRole('checkbox', { name: /^P009, revisat/ })).toBeDefined()
})

it('no es perd el que s’està escrivint quan arriba un canvi', async () => {
  const { mock } = await open('/el-meu-dia', 'neu01')
  const notes = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: /Observacions/ })
  const myDay = vi.spyOn(mock, 'myDay')
  await userEvent.type(notes, 'Ha dormit malament')
  mock.touch()
  await waitFor(() => expect(myDay).toHaveBeenCalled())
  await userEvent.type(notes, ' dues nits')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Observacions/ }).value).toBe('Ha dormit malament dues nits')
})
