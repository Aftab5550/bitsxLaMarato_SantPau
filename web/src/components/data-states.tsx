import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ApiRequestError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'

function errorMessage(error: unknown): string {
  return error instanceof ApiRequestError ? error.message : ca.errors.unexpected
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" className="flex flex-col gap-3 py-2">
      <span className="sr-only">{ca.status.loading}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="h-9 animate-pulse rounded-control bg-unavailable" />
      ))}
    </div>
  )
}

interface MessageProps {
  title: string
  detail?: string
  action?: ReactNode
  /** El missatge és tota la pantalla i no hi ha cap altre títol. */
  isPage?: boolean
}

export function EmptyState({ title, detail, action, isPage = false }: MessageProps) {
  const Title = isPage ? 'h1' : 'p'
  return (
    <div className="rounded-panel border border-line bg-page px-6 py-8">
      <Title className="text-item">{title}</Title>
      {detail && <p className="mt-1 max-w-prose text-ink-soft">{detail}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-panel border border-critical bg-surface px-6 py-5">
      <p className="text-item text-critical">{ca.status.errorTitle}</p>
      <p className="mt-1 text-ink-soft">{errorMessage(error)}</p>
      <Button variant="secondary" className="mt-4" onClick={onRetry}>
        {ca.status.retry}
      </Button>
    </div>
  )
}

/** Error d'una acció, al costat del botó que l'ha provocat. */
export function ActionError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p role="alert" className="text-small text-critical">
      {errorMessage(error)}
    </p>
  )
}

interface QueryViewProps<T> {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  loading?: ReactNode
}

/** Càrrega, error amb reintent, buit i dades, sempre en el mateix ordre. */
export function QueryView<T>({ query, children, isEmpty, empty, loading }: QueryViewProps<T>) {
  if (query.data !== undefined) return isEmpty?.(query.data) ? empty : children(query.data)
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return loading ?? <LoadingState />
}
