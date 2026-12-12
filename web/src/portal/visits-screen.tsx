import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import type { PortalVisitSummary } from '@/api/portal-contract'
import { formatDayLong, formatTime } from '@/lib/dates'
import { usePortalSession, useVisits } from './api'
import { PortalQuery, PortalScreen, VisitState } from './components'
import { text } from './text'

export function VisitsScreen() {
  const visits = useVisits()
  const { kind } = usePortalSession()
  return (
    <PortalScreen title={text.visits.title}>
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
                <p className="mb-2 text-portal-lead font-semibold">
                  {text.visits.stage(agenda.stage.position, agenda.stage.total)}
                </p>
              )}
              {months.map((month) => (
                <VisitList
                  key={month}
                  title={text.visits.month(`${month}-01`)}
                  visits={rest.filter((visit) => visit.date.startsWith(month))}
                />
              ))}
              {past.length > 0 && <VisitList title={text.visits.past} visits={past} />}
            </>
          )
        }}
      </PortalQuery>
    </PortalScreen>
  )
}

function VisitList({ title, visits }: { title: string; visits: readonly PortalVisitSummary[] }) {
  return (
    <section className="mt-6">
      <h2 className="font-semibold text-brand-strong">{title}</h2>
      <ul className="mt-1 divide-y divide-line border-y border-line">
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
    </section>
  )
}
