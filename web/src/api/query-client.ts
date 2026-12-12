import { QueryClient } from '@tanstack/react-query'
import { ApiRequestError } from './client'

/** Els errors del contracte (401, 403, 409, 422…) no s'arreglen repetint la petició. */
const isWorthRetrying = (error: unknown) =>
  !(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failures, error) => failures < 2 && isWorthRetrying(error),
      },
    },
  })
