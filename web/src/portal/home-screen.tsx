import { FlaskConical, Paperclip, Users, Watch } from 'lucide-react'
import { Link } from 'react-router'
import { addDays, dayOf, formatTime } from '@/lib/dates'
import { isOpenRequest, usePortalSession, useVisit, useVisits } from './api'
import { BigButton, PortalQuery, PortalScreen } from './components'
import { ConfirmVisit } from './confirm-visit'
import { Reminders, TeamNotices } from './notices'
import { RequestLink, RequestStatus } from './request-status'
import { StudyProgress } from './study-progress'
import { dateFrom, text } from './text'

const ACTIONS = [
  { to: '/pacient/material', label: text.material.title, icon: Paperclip },
  { to: '/pacient/familia', label: text.family.title, icon: Users },
  { to: '/pacient/dispositius', label: text.devices.title, icon: Watch },
  { to: '/pacient/estudi', label: text.study.title, icon: FlaskConical },
]

export function HomeScreen() {
  const { now, kind, logged_in_at } = usePortalSession()
  const visits = useVisits()
  return (
    <PortalScreen title={text.home.title}>
      <TeamNotices />
      <PortalQuery query={visits}>
        {(agenda) => {
          const next = agenda.visits.find((visit) => visit.date > dayOf(now) && visit.state !== 'cancelled')
          if (next) return <NextVisit key={next.date} date={next.date} />
          return (
            <p className="rounded-panel bg-page px-5 py-8 text-portal-lead">
              {kind === 'participant' ? text.home.empty : text.home.emptyRelative}
            </p>
          )
        }}
      </PortalQuery>
      <Reminders />
      {visits.data && <StudyProgress agenda={visits.data} />}
      {kind === 'participant' && <Actions />}
      <p className="mt-10 text-ink-soft">{text.home.loggedIn(formatTime(logged_in_at))}</p>
    </PortalScreen>
  )
}

const Actions = () => (
  <section aria-labelledby="accions" className="mt-10">
    <h2 id="accions" className="text-portal-lead font-semibold">{text.home.actions}</h2>
    <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
      {ACTIONS.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <Link
            to={to}
            className="flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-panel border border-line-strong px-3 py-4 text-center font-semibold hover:bg-page active:bg-brand-soft"
          >
            <Icon className="size-9 text-brand-action" aria-hidden />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  </section>
)

function NextVisit({ date }: { date: string }) {
  const { now, kind, participant_id } = usePortalSession()
  const visit = useVisit(date)
  const today = dayOf(now)
  return (
    <PortalQuery query={visit}>
      {(data) => {
        const detail = text.stateDetail[data.state]
        return (
          <section aria-labelledby="propera">
            <h2 id="propera" className="font-semibold text-ink-soft">
              {kind === 'participant' ? text.home.next : text.home.nextOf(participant_id)}
            </h2>
            <div className="mt-2 rounded-panel bg-brand-soft px-5 py-4">
              <p className="text-portal-date font-semibold text-balance text-brand-strong">
                {dateFrom(today, addDays(today, 1), date)}
              </p>
              <p className="mt-2 text-portal-lead font-semibold">{text.visit.arrive(formatTime(data.arrival))}</p>
              <p>{text.visit.building(data.buildings)}</p>
              {/* Amb moltes proves, la llista és al detall: aquí el botó de confirmar s'ha de veure sense baixar. */}
              {data.steps.length > 2 ? (
                <p>{text.home.steps(data.steps.length)}</p>
              ) : (
                data.steps.map((step) => <p key={step.start}>{step.guide.name}</p>)
              )}
            </div>
            {detail && <p className="mt-4 font-semibold">{detail}</p>}
            <div className="mt-4 flex flex-col gap-3">
              {/* Un rebuig ja surt als avisos. */}
              {isOpenRequest(data.request) && <RequestStatus request={data.request} />}
              <ConfirmVisit visit={data} />
              <BigButton asChild variant="secondary">
                <Link to={`/pacient/visites/${date}`}>
                  {kind === 'participant' ? text.home.open : text.home.openRelative}
                </Link>
              </BigButton>
              <RequestLink visit={data} />
            </div>
          </section>
        )
      }}
    </PortalQuery>
  )
}
