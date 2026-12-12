import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { api } from './client'

const KEY = 'changes'

/**
 * Posa la pantalla al dia quan un altre aparell canvia les dades: pregunta la revisió cada pocs segons
 * i, només si ha canviat, torna a demanar el que es veu. La primera lectura no refresca res.
 */
export function useLiveChanges(intervalMs = 2000): void {
  const client = useQueryClient()
  const revision = useQuery({
    queryKey: [KEY],
    queryFn: ({ signal }) => api.get('/api/changes', { signal }),
    refetchInterval: intervalMs,
    staleTime: 0,
    // Ja es torna a preguntar a l'interval següent.
    retry: false,
  }).data?.revision
  const seen = useRef(revision)

  useEffect(() => {
    if (revision === undefined || revision === seen.current) return
    const first = seen.current === undefined
    seen.current = revision
    if (!first) void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== KEY })
  }, [client, revision])
}
