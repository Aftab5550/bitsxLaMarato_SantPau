import { CalendarDays, CircleQuestionMark, House, MessagesSquare, NotebookPen, type LucideIcon } from 'lucide-react'
import { Link, Navigate, NavLink, Outlet } from 'react-router'
import { ApiRequestError } from '@/api/client'
import { useLiveChanges } from '@/api/live'
import { PortalSessionContext, usePortalCan, usePortalSession, usePortalSessionQuery } from './api'
import { BigButton, PortalQuery, PortalScreen } from './components'
import { Reminders } from './notices'
import { text } from './text'

const CONTENT_ID = 'contingut'
const TABS: { to: string; label: string; icon: LucideIcon; participantOnly?: boolean; relativeOnly?: boolean }[] = [
  { to: '/pacient', label: text.nav.home, icon: House },
  { to: '/pacient/visites', label: text.nav.visits, icon: CalendarDays },
  { to: '/pacient/diari', label: text.nav.diary, icon: NotebookPen, participantOnly: true },
  { to: '/pacient/xat', label: text.nav.chat, icon: MessagesSquare, participantOnly: true },
  { to: '/pacient/ajuda', label: text.nav.help, icon: CircleQuestionMark, relativeOnly: true },
]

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
  const tabs = TABS.filter((tab) => !(session.data.kind === 'participant' ? tab.relativeOnly : tab.participantOnly))
  return (
    <PortalSessionContext value={session.data}>
      <div data-portal className="flex min-h-dvh flex-col wrap-anywhere text-portal">
        <a
          href={`#${CONTENT_ID}`}
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-3"
        >
          {text.skip}
        </a>
        {/* Al mòbil, a baix i sempre visible. `basis-20`: amb la lletra molt gran, les pestanyes fan dues files. Amb la lletra molt ampliada ocuparia mitja pantalla: deixa d'estar fixa. */}
        <nav
          aria-label={text.nav.label}
          className="sticky bottom-0 z-40 order-last border-t border-line bg-surface md:static md:order-first md:border-t-0 md:border-b print:hidden [@media(max-height:30rem)]:static"
        >
          <ul className="mx-auto flex max-w-160 flex-wrap md:gap-2 md:px-4">
            {tabs.map(({ to, label, icon: Icon }) => (
              <li key={to} className="flex-1 basis-20">
                <NavLink
                  to={to}
                  end={to === '/pacient'}
                  className="flex min-h-16 flex-col items-center justify-center gap-0.5 border-t-4 border-transparent px-1 pb-1 text-portal-tab font-semibold text-ink-soft -outline-offset-2 aria-[current=page]:border-brand-action aria-[current=page]:text-brand-action md:flex-row md:gap-2 md:border-t-0 md:border-b-4 md:pt-1"
                >
                  <Icon className="size-6 shrink-0" aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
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
    <PortalScreen title={text.home.title}>
      <p className="rounded-panel bg-page px-5 py-8 text-portal-lead">{text.home.noAgenda(participant_id)}</p>
      <Reminders />
    </PortalScreen>
  )
}

export function PortalNotFound() {
  return (
    <PortalScreen title={text.status.notFound}>
      <BigButton asChild>
        <Link to="/pacient">{text.status.goHome}</Link>
      </BigButton>
    </PortalScreen>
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
