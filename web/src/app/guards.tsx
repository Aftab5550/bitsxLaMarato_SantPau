import type { ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { EmptyState } from '@/components/data-states'
import { Screen } from '@/components/screen'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { homeFor } from './navigation'
import type { Action, View } from './permissions'
import { useCan, useSession } from './session'

function GoHome() {
  const { user } = useSession()
  return (
    <Button asChild variant="secondary">
      <Link to={homeFor(user)}>{ca.status.goHome}</Link>
    </Button>
  )
}

interface RequireViewProps {
  view: View
  /** Permís de més, per a pantalles que no són només de lectura. */
  action?: Action
  children: ReactNode
}

export function RequireView({ view, action, children }: RequireViewProps) {
  const can = useCan()
  if (can(`view:${view}`) && (!action || can(action))) return children
  return (
    <Screen name={ca.status.noAccessTitle}>
      <EmptyState isPage title={ca.status.noAccessTitle} detail={ca.status.noAccessDetail} action={<GoHome />} />
    </Screen>
  )
}

/** "/" és el Centre de control, però cada rol entra per la seva primera pantalla. */
export function Home({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const home = homeFor(user)
  return home === '/' ? children : <Navigate to={home} replace />
}

export function NotFound() {
  return (
    <Screen name={ca.status.notFoundTitle}>
      <EmptyState isPage title={ca.status.notFoundTitle} detail={ca.status.notFoundDetail} action={<GoHome />} />
    </Screen>
  )
}

/** Error de programació: no pot dependre de la sessió ni del marc. */
export function Crash() {
  return (
    <div className="mx-auto mt-24 max-w-lg px-8">
      <EmptyState
        isPage
        title={ca.status.crashTitle}
        detail={ca.status.crashDetail}
        action={
          <Button asChild variant="secondary">
            <a href="/">{ca.status.goHome}</a>
          </Button>
        }
      />
    </div>
  )
}
