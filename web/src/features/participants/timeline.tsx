import type { Participant, Study } from '@/api/contract'
import { useSession } from '@/app/session'
import { EmptyState } from '@/components/data-states'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayMonth, formatDayRange, formatMonth } from '@/lib/dates'
import { lowerFirst, upperFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { timelineRows, timelineScale, type Mark } from './timeline-layout'

const text = ca.participant
const MARKS: Mark[] = ['done', 'scheduled', 'request', 'conflict']
/** Cada estat té la seva forma, no només el seu color. */
const MARK_CLASS: Record<Mark, string> = {
  done: 'rounded-full border-brand-action bg-brand-action',
  scheduled: 'rounded-full border-info bg-surface',
  request: 'rounded-[2px] border-pending bg-surface',
  conflict: 'rotate-45 rounded-[2px] border-critical bg-critical',
}

function Point({ mark, className }: { mark: Mark; className?: string }) {
  return <span aria-hidden className={cn('block size-3 border-2', MARK_CLASS[mark], className)} />
}

export function Timeline({ participant, study }: { participant: Participant; study: Study }) {
  const today = dayOf(useSession().now)
  const scale = timelineScale(participant.visits)
  if (!scale) return <EmptyState title={text.noTimeline} detail={text.noTimelineDetail} />

  const rows = timelineRows(participant.appointments, study.activities)
  const used = new Set(rows.flatMap((row) => row.points.map((point) => point.mark)))
  const windows = participant.visits.flatMap(({ visit_id: id, window }) => (window ? [{ id, ...window }] : []))
  const visitName = (id: string) => study.visits.find((visit) => visit.id === id)?.name ?? id
  const showsToday = scale.contains(today)

  return (
    <section aria-label={text.timeline}>
      <div className="relative overflow-hidden rounded-panel border border-line">
        {/* Capa de fons: mesos, finestres i avui. El text equivalent és a la llista i a cada fila. */}
        <div aria-hidden className="absolute inset-y-0 right-0 left-41">
          {scale.months.map((month) => (
            <span
              key={month}
              className="absolute top-1.5 border-l border-line-strong pl-1 text-small text-ink-soft"
              style={{ left: `${scale.position(month)}%` }}
            >
              {upperFirst(formatMonth(month))}
            </span>
          ))}
          {windows.map((window) => {
            const left = scale.position(window.from)
            // La línia d'avui taparia el nom si anés centrat.
            const crossed = showsToday && window.from <= today && today <= window.to
            return (
              <span
                key={window.id}
                title={text.window(visitName(window.id), formatDayRange(window.from, window.to))}
                className={cn(
                  'absolute top-7.5 bottom-0 bg-brand-soft pt-1 text-small font-semibold text-brand-strong',
                  crossed ? 'pl-2' : 'text-center',
                )}
                style={{ left: `${left}%`, width: `${scale.position(window.to, 1) - left}%` }}
              >
                {window.id}
              </span>
            )
          })}
          {showsToday && (
            <span
              className="absolute top-7.5 bottom-2 w-0.5 -translate-x-1/2 bg-ink"
              style={{ left: `${scale.position(today, 0.5)}%` }}
            />
          )}
        </div>
        <ul className="sr-only">
          {windows.map((window) => (
            <li key={window.id}>{text.window(visitName(window.id), formatDayRange(window.from, window.to))}</li>
          ))}
        </ul>
        <div className="h-14.5" />
        {rows.map((row) => (
          <div key={row.name} className="relative flex h-8.5 items-center border-t border-line">
            <h3 className="w-41 shrink-0 pl-3.5 text-item">{row.name}</h3>
            <ul className="relative h-full flex-1">
              {row.points.map(({ day, mark }) => {
                const label = `${formatDayMonth(day)}, ${lowerFirst(text.legend[mark])}`
                return (
                  <li
                    key={day}
                    title={label}
                    className="absolute top-1/2 -translate-1/2"
                    style={{ left: `${scale.position(day, 0.5)}%` }}
                  >
                    <Point mark={mark} />
                    <span className="sr-only">{label}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <ul aria-hidden className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-small text-ink-soft">
        {MARKS.filter((mark) => used.has(mark)).map((mark) => (
          <li key={mark} className="flex items-center gap-1.5">
            <Point mark={mark} className={mark === 'conflict' ? 'size-2.5' : undefined} />
            {text.legend[mark]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-[2px] border border-line bg-brand-soft" />
          {text.legend.window}
        </li>
        {showsToday && (
          <li className="flex items-center gap-1.5">
            <span className="h-3.5 w-0.5 bg-ink" />
            {text.legend.today}
          </li>
        )}
      </ul>
    </section>
  )
}
