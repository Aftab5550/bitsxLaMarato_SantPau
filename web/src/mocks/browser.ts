import { setupWorker } from 'msw/browser'
import { createHandlers } from './handlers'
import { createMockApi } from './state'

/** Fa de galeta de sessió: en recarregar es manté el rol, però l'estat torna a l'inici. */
const USER_KEY = 'demo-user'
const PORTAL_KEY = 'demo-portal'

export async function startMockApi() {
  const mock = createMockApi({
    userId: sessionStorage.getItem(USER_KEY),
    onUserChange: (id) => sessionStorage.setItem(USER_KEY, id),
    portalId: sessionStorage.getItem(PORTAL_KEY),
    onPortalChange: (id) => {
      if (id) sessionStorage.setItem(PORTAL_KEY, id)
      else sessionStorage.removeItem(PORTAL_KEY)
    },
  })
  await setupWorker(...createHandlers(mock)).start({ quiet: true, onUnhandledFrame: 'bypass' })
}
