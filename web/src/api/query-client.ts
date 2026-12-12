import { QueryClient } from '@tanstack/react-query'
import { ApiRequestError } from './client'

/** Els errors del contracte (401, 403, 409, 422…) no s'arreglen repetint la petició. */
const isWorthRetrying = (error: unknown) =>
  !(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      // Sense connexió, per defecte les peticions s'aturen i la pantalla es queda carregant. Volem l'error i el reintent.
      mutations: { networkMode: 'always' },
      queries: {
        networkMode: 'always',
        staleTime: 30_000,
        retry: (failures, error) => failures < 2 && isWorthRetrying(error),
      },
    },
  })
