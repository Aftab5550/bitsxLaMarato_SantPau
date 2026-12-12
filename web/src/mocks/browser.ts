import { setupWorker } from 'msw/browser'
import { createHandlers } from './handlers'
import { createMockApi } from './state'

/** Fa de galeta de sessió: en recarregar es manté el rol, però l'estat torna a l'inici. */
const USER_KEY = 'demo-user'

export async function startMockApi() {
  const mock = createMockApi({
    userId: sessionStorage.getItem(USER_KEY),
    onUserChange: (id) => sessionStorage.setItem(USER_KEY, id),
  })
  await setupWorker(...createHandlers(mock)).start({ quiet: true, onUnhandledFrame: 'bypass' })
}
