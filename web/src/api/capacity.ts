import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { BlockRequest, ISODate } from './contract'

export function useCapacity({ from, weeks }: { from: ISODate; weeks: number }) {
  return useQuery({
    queryKey: ['capacity', { from, weeks }],
    queryFn: ({ signal }) => api.get('/api/capacity', { query: { from, weeks }, signal }),
  })
}

export function useSections() {
  return useQuery({
    queryKey: ['availability-sections'],
    queryFn: ({ signal }) => api.get('/api/availability/sections', { signal }),
  })
}

/** Cites que quedarien en conflicte. null = encara no hi ha cap franja per comprovar. */
export function usePreviewBlock(block: Omit<BlockRequest, 'reason'> | null) {
  return useQuery({
    queryKey: ['preview-block', block],
    queryFn: ({ signal }) => api.post('/api/availability/blocks/preview', { body: { ...block!, reason: '' }, signal }),
    enabled: block !== null,
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  })
}

export function useCreateBlock() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: BlockRequest) => api.post('/api/availability/blocks', { body }),
    // Canvia agenda, capacitat, imprevistos i registre.
    onSettled: () => client.invalidateQueries(),
  })
}
