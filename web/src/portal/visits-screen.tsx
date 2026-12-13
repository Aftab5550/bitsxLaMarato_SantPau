import { CalendarDays, ChevronRight, List } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { PortalVisitSummary } from '@/api/portal-contract'
import { dayOf, formatDayLong, formatTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { usePortalSession, useVisits } from './api'
import { PortalQuery, ViewSwitch, VisitState } from './components'
import { MonthCalendar } from './month-calendar'
import { HubScreen } from './hub'
import { text } from './text'

export function VisitsScreen() {
  const visits = useVisits()
  const { kind, now } = usePortalSession()
  const [view, setView] = useState<'list' | 'calendar'>('list')
  return (
    <HubScreen title={text.visits.title} crumb={text.visits.crumb}>
      <PortalQuery query={visits}>
        {(agenda) => {
          if (agenda.visits.length === 0) {
            return (
              <p className="rounded-panel bg-page px-5 py-8 text-portal-lead">
                {kind === 'participant' ? text.home.empty : text.home.emptyRelative}
              </p>
            )
          }
          const past = agenda.visits.filter((visit) => visit.state === 'done')
          const rest = agenda.visits.filter((visit) => visit.state !== 'done')
          const months = [...new Set(rest.map((visit) => visit.date.slice(0, 7)))]
          return (
            <>
              {agenda.stage && (
                <p className="mb-4 text-portal-lead font-semibold">
                  {text.visits.stage(agenda.stage.position, agenda.stage.total)}
                </p>
              )}
              <ViewSwitch
                label={text.visits.view}
                value={view}
                onChange={setView}
                options={[
                  { id: 'list', label: text.visits.list, icon: List },
                  { id: 'calendar', label: text.visits.calendar, icon: CalendarDays },
                ]}
              />
              {view === 'calendar' && <MonthCalendar visits={agenda.visits} today={dayOf(now)} />}
              {view === 'list' && months.map((month) => (
                <VisitList
                  key={month}
                  title={text.visits.month(`${month}-01`)}
                  visits={rest.filter((visit) => visit.date.startsWith(month))}
                />
              ))}
              {view === 'list' && past.length > 0 && <VisitList title={text.visits.past} visits={past} />}
            </>
          )
        }}
      </PortalQuery>
    </HubScreen>
  )
}

function VisitList({ title, visits }: { title: string; visits: readonly PortalVisitSummary[] }) {
  return (
    <section className="mt-6">
      <h2 className="font-semibold text-brand-strong">{title}</h2>
      <VisitRows visits={visits} className="mt-1 border-y border-line" />
    </section>
  )
}

/** Una fila per visita, amb la data, l'hora d'arribada i l'estat. També surt a Inici. */
export function VisitRows({ visits, className }: { visits: readonly PortalVisitSummary[]; className?: string }) {
  return (
      <ul className={cn('divide-y divide-line', className)}>
        {visits.map((visit) => (
          <li key={visit.date}>
            <Link
              to={`/pacient/visites/${visit.date}`}
              className="flex items-center gap-3 py-4 hover:bg-page active:bg-brand-soft"
            >
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="inline-block text-portal-lead font-semibold first-letter:uppercase">
                  {formatDayLong(visit.date)}
                </span>
                {!['in_progress', 'done', 'cancelled'].includes(visit.state) && (
                  <span>{text.visit.arrive(formatTime(visit.arrival))}</span>
                )}
                <VisitState state={visit.state} />
              </span>
              <ChevronRight className="size-6 shrink-0 text-ink-soft" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
  )
}
