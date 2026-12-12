import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { ISODate } from './contract'

export function useCapacity({ from, weeks }: { from: ISODate; weeks: number }) {
  return useQuery({
    queryKey: ['capacity', { from, weeks }],
    queryFn: ({ signal }) => api.get('/api/capacity', { query: { from, weeks }, signal }),
  })
}
