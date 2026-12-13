import { Link, Navigate, Outlet } from 'react-router'
import { ApiRequestError } from '@/api/client'
import { useLiveChanges } from '@/api/live'
import { PortalSessionContext, usePortalCan, usePortalSession, usePortalSessionQuery } from './api'
import { BigButton, PortalQuery } from './components'
import { Reminders } from './notices'
import { HubScreen } from './hub'
import { text } from './text'

const CONTENT_ID = 'contingut'
export function PortalLayout() {
  const session = usePortalSessionQuery()
  useLiveChanges()

  // Encara que hi hagi dades d'abans: pot ser que li hagin tret l'accés amb la pantalla oberta.
  if (session.error instanceof ApiRequestError && session.error.code === 'unauthorized') {
    return <Navigate to="/pacient/entrar" replace />
  }
  if (!session.data) {
    return (
      <div className="mx-auto max-w-160 px-4 py-8 text-portal">
        <PortalQuery query={session}>{() => null}</PortalQuery>
      </div>
    )
  }
  return (
    <PortalSessionContext value={session.data}>
      <div data-portal className="flex min-h-dvh flex-col wrap-anywhere text-portal">
        <a
          href={`#${CONTENT_ID}`}
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-3"
        >
          {text.skip}
        </a>
        {/* El menú és la graella de 6 caselles de dalt de cada pantalla: ja no hi ha barra de pestanyes. */}
        <div id={CONTENT_ID} tabIndex={-1} className="flex-1 outline-none">
          <Outlet />
        </div>
      </div>
    </PortalSessionContext>
  )
}

/** Un familiar sense permís per veure l'agenda. Els recordatoris, si els pot rebre, sí que li arriben. */
export function AgendaGate() {
  const { participant_id } = usePortalSession()
  if (usePortalCan('view_agenda')) return <Outlet />
  return (
    <HubScreen title={text.home.title} crumb={text.home.eyebrow}>
      <p className="rounded-panel bg-page px-5 py-8 text-portal-lead">{text.home.noAgenda(participant_id)}</p>
      <Reminders />
    </HubScreen>
  )
}

export function PortalNotFound() {
  return (
    <HubScreen title={text.status.notFound} crumb={text.status.notFoundCrumb}>
      <BigButton asChild>
        <Link to="/pacient">{text.status.goHome}</Link>
      </BigButton>
    </HubScreen>
  )
}

/** Error de programació: no pot dependre de la sessió. */
export function PortalCrash() {
  return (
    <main className="mx-auto flex max-w-160 flex-col gap-6 px-4 py-12 text-portal">
      <h1 className="text-portal-date font-semibold">{text.status.crash}</h1>
      <BigButton asChild>
        <a href="/pacient">{text.status.goHome}</a>
      </BigButton>
    </main>
  )
}
