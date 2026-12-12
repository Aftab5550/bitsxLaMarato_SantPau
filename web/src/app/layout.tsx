import { Navigate, Outlet } from 'react-router'
import { ApiRequestError } from '@/api/client'
import { useSessionQuery } from '@/api/session'
import { ErrorState, LoadingState } from '@/components/data-states'
import { ca } from '@/i18n/ca'
import { Header } from './header'
import { SessionContext } from './session'
import { Sidebar } from './sidebar'
import { StudyFilterProvider } from './study-filter-provider'

export function Layout() {
  const session = useSessionQuery()

  if (session.error instanceof ApiRequestError && session.error.code === 'unauthorized') {
    return <Navigate to="/entrar" replace />
  }
  if (!session.data) {
    return (
      <div className="mx-auto mt-24 w-full max-w-lg px-8">
        {session.isError ? (
          <ErrorState error={session.error} onRetry={() => void session.refetch()} />
        ) : (
          <LoadingState rows={3} />
        )}
      </div>
    )
  }
  return (
    <SessionContext value={session.data}>
      <StudyFilterProvider>
        <a
          href="#contingut"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2"
        >
          {ca.app.skipToContent}
        </a>
        <div className="flex h-screen min-w-7xl print:block print:h-auto print:min-w-0">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <Header />
            <Outlet />
          </div>
        </div>
      </StudyFilterProvider>
    </SessionContext>
  )
}
