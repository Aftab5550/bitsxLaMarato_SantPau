import { ChevronDown, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { IS_DEMO } from '@/api/demo'
import type { PortalVisitSummary } from '@/api/portal-contract'
import { addDays, dayOf, formatDayLong, formatTime } from '@/lib/dates'
import { lowerFirst } from '@/lib/text'
import { isOpenRequest, usePortalDemoReset, usePortalSession, useVisit, useVisits } from './api'
import { BigButton, PortalQuery } from './components'
import { HubScreen } from './hub'
import { ConfirmVisit } from './confirm-visit'
import { MonthCalendar } from './month-calendar'
import { Reminders, TeamNotices } from './notices'
import { RequestLink, RequestStatus } from './request-status'
import { dateFrom, text } from './text'
import { VisitRows } from './visits-screen'

export function HomeScreen() {
  const { now, kind, logged_in_at } = usePortalSession()
  const visits = useVisits()
  const today = dayOf(now)
  return (
    <HubScreen title={text.home.title} crumb={text.home.eyebrow}>
      <PortalQuery query={visits}>
        {(agenda) => {
          const cancelled = agenda.visits.find((visit) => visit.date >= today && visit.state === 'cancelled')
          const next = agenda.visits.find((visit) => visit.date > today && visit.state !== 'cancelled')
          const past = agenda.visits.filter((visit) => visit.state === 'done')
          const rest = agenda.visits.filter((visit) => visit.state !== 'done')
          return (
            <>
              <SmsNotice time={formatTime(logged_in_at)} />
              <div className="mt-4 empty:hidden">
                <TeamNotices />
              </div>
              {cancelled && <CancelledVisit visit={cancelled} today={today} />}
              {next ? (
                <NextVisit key={next.date} date={next.date} />
              ) : (
                <p className="mt-6 rounded-panel bg-page px-5 py-8 text-portal-lead">
                  {kind === 'participant' ? text.home.empty : text.home.emptyRelative}
                </p>
              )}
              {agenda.visits.length > 0 && (
                <section aria-labelledby="calendari" className="mt-10">
                  <h2 id="calendari" className="text-portal-lead font-semibold">{text.home.calendar}</h2>
                  <p className="text-ink-soft">{text.home.calendarHint}</p>
                  <div className="mt-3 rounded-panel border border-line-strong bg-surface px-3 pb-4">
                    <MonthCalendar visits={agenda.visits} today={today} />
                  </div>
                </section>
              )}
              {rest.length > 0 && (
                <Collapsible title={text.home.upcoming} count={rest.length}>
                  <VisitRows visits={rest} />
                </Collapsible>
              )}
              {past.length > 0 && (
                <Collapsible title={text.home.past} count={past.length}>
                  <VisitRows visits={past} />
                </Collapsible>
              )}
              <Reminders />
            </>
          )
        }}
      </PortalQuery>
      {IS_DEMO && kind === 'participant' && <ResetDemo />}
    </HubScreen>
  )
}

/** L'avís d'entrada que s'enviaria per SMS. Es pot tancar; torna a sortir en tornar a entrar. */
function SmsNotice({ time }: { time: string }) {
  const [open, setOpen] = useState(true)
  if (!open) return null
  return (
    <section aria-labelledby="sms-entrada" className="relative mt-4 rounded-panel bg-unavailable px-5 py-4 pr-16">
      <h2 id="sms-entrada" className="text-sm font-semibold text-ink-soft">{text.home.smsTitle}</h2>
      <p className="mt-1">{text.home.smsBody(time)}</p>
      <p className="mt-1 text-sm text-ink-soft">{text.home.smsExample}</p>
      <BigButton
        variant="quiet"
        className="absolute top-1 right-1 size-14 px-0"
        aria-label={text.home.smsClose}
        onClick={() => setOpen(false)}
      >
        <X aria-hidden />
      </BigButton>
    </section>
  )
}

function NextVisit({ date }: { date: string }) {
  const { now, kind, participant_id, logged_in_at } = usePortalSession()
  const visit = useVisit(date)
  const today = dayOf(now)
  const [sms, setSms] = useState(false)
  return (
    <PortalQuery query={visit}>
      {(data) => {
        // Si l'ha cancel·lada sencera des d'aquí, Inici ja la mostra cancel·lada mentre l'equip la reprograma.
        // Només la que ha cancel·lat en aquesta entrada: la demo comença sense cap visita cancel·lada.
        if (
          isOpenRequest(data.request) && data.request.kind === 'cancel' && !data.request.appointment_id &&
          data.request.created_at >= logged_in_at
        ) {
          return <CancelledVisit visit={data} today={today} />
        }
        const detail = text.stateDetail[data.state]
        return (
          <>
            <section aria-labelledby="propera" className="mt-6 rounded-panel border border-line-strong bg-surface px-5 py-4">
              <h2 id="propera" className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
                {kind === 'participant' ? text.home.nextLabel : text.home.nextOfLabel(participant_id)}
              </h2>
              <p className="mt-1 text-portal-date font-semibold text-balance text-brand-strong">
                {dateFrom(today, addDays(today, 1), date)}
              </p>
              <p className="mt-1 text-portal-lead font-semibold">
                <span>{text.visit.arrive(formatTime(data.arrival))}</span> · <span>{text.visit.building(data.buildings)}</span>
              </p>
              <p className="text-ink-soft">
                {text.home.cancelledWhich(lowerFirst(text.progress.name(data.visit_name)), data.day_number, data.day_count)}
              </p>
              {/* Amb moltes proves, la llista és al detall: aquí la casella de confirmar s'ha de veure sense baixar. */}
              {data.steps.length > 2 ? (
                <p>{text.home.steps(data.steps.length)}</p>
              ) : (
                data.steps.map((step) => <p key={step.start}>{step.guide.name}</p>)
              )}
              {detail && <p className="mt-3 font-semibold">{detail}</p>}
              {isOpenRequest(data.request) && (
                <div className="mt-3">
                  <RequestStatus request={data.request} />
                </div>
              )}
              {(data.can_confirm || data.confirmed) && (
                <div className="mt-4 rounded-panel bg-brand-soft p-3">
                  <ConfirmVisit visit={data} checkbox />
                  {!data.confirmed && data.can_confirm && (
                    <p className="mt-3 flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded-block bg-ink px-1.5 text-sm font-bold whitespace-nowrap text-white">SMS</span>
                      <span>
                        {text.home.smsReminderBefore}
                        <button
                          type="button"
                          className="font-semibold text-brand-action underline"
                          aria-expanded={sms}
                          onClick={() => setSms(!sms)}
                        >
                          {text.home.smsReminderLink}
                        </button>
                        .
                      </span>
                    </p>
                  )}
                  {!data.confirmed && sms && (
                    <div role="note" className="mt-3 rounded-panel bg-surface px-4 py-3">
                      <p className="text-sm font-semibold text-ink-soft">{text.home.smsReminderFrom}</p>
                      <p>
                        {text.home.smsReminderText(formatDayLong(date), formatTime(data.arrival))}{' '}
                        <Link to={`/pacient/visites/${date}`} className="font-semibold text-brand-action underline">
                          {`lamevaruta.santpau.cat/c/${participant_id.toLowerCase()}`}
                        </Link>
                      </p>
                      <p className="mt-1 text-sm text-ink-soft">{text.home.smsExample}</p>
                    </div>
                  )}
                </div>
              )}
              <BigButton asChild className="mt-4">
                <Link to={`/pacient/visites/${date}`}>
                  {kind === 'participant' ? text.home.agenda : text.home.openRelative}
                </Link>
              </BigButton>
            </section>
            <div className="mt-3">
              <RequestLink visit={data} prominent />
            </div>
          </>
        )
      }}
    </PortalQuery>
  )
}

function CancelledVisit({ visit, today }: { visit: PortalVisitSummary; today: string }) {
  const detail = useVisit(visit.date)
  const byYou = detail.data?.request?.kind === 'cancel'
  return (
    <section aria-labelledby="cancel-lada" className="mt-6 rounded-panel border-2 border-critical bg-surface px-5 py-4">
      <h2 id="cancel-lada" className="font-semibold text-critical">{text.home.cancelled}</h2>
      <p className="mt-1 text-portal-date font-semibold text-balance">
        {dateFrom(today, addDays(today, 1), visit.date)}
      </p>
      <p className="mt-1 text-portal-lead font-semibold">
        {text.home.cancelledWhen(formatTime(visit.arrival), text.visit.building(visit.buildings))}
      </p>
      <p className="text-ink-soft">
        {text.home.cancelledWhich(lowerFirst(text.progress.name(visit.visit_name)), visit.day_number, visit.day_count)}
      </p>
      <p className="mt-3 rounded-control border-l-4 border-critical bg-critical-bg px-4 py-3">
        {byYou ? text.home.cancelledByYou : text.home.cancelledByTeam}
      </p>
      <BigButton asChild variant="secondary" className="mt-4">
        <Link to={`/pacient/visites/${visit.date}`}>{text.home.cancelledOpen}</Link>
      </BigButton>
    </section>
  )
}

/** Tancada, la llista no es pinta: així no repeteix el que ja diu la targeta de la propera visita. */
function Collapsible({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <details
      className="group mt-4 rounded-panel border border-line-strong bg-surface"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-5 py-3 text-portal-lead font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        <span className="rounded-full bg-brand-soft px-3 py-0.5 text-portal-tab text-brand-strong">{count}</span>
        <ChevronDown className="size-6 shrink-0 text-brand-action group-open:rotate-180" aria-hidden />
      </summary>
      {open && <div className="border-t border-line px-5">{children}</div>}
    </details>
  )
}

/** Només a la demo: torna totes les dades al principi (també les de la web professional). */
function ResetDemo() {
  const reset = usePortalDemoReset()
  return (
    <p className="mt-10 text-center">
      <button
        type="button"
        className="min-h-14 px-2 text-ink-soft underline hover:text-ink"
        disabled={reset.isPending}
        onClick={() => reset.mutate()}
      >
        {reset.isPending ? text.home.resetting : text.home.resetDemo}
      </button>
    </p>
  )
}
