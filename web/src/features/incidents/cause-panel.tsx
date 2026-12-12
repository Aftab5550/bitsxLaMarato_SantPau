import type { InfeasibilityCause } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { formatDayLong, formatDayRange, formatWeekday } from '@/lib/dates'
import { cn } from '@/lib/utils'

const text = ca.cause

function Bar({ label, minutes, scale, over }: { label: string; minutes: number; scale: number; over: boolean }) {
  return (
    <div className="mt-3">
      <p className="flex items-baseline justify-between text-small">
        {label}
        <span className={cn('text-item', over && 'text-critical')}>{ca.incident.minutes(minutes)}</span>
      </p>
      <div
        aria-hidden
        className={cn('mt-1 h-3 rounded-[3px]', over ? 'bg-critical' : 'bg-brand')}
        style={{ width: `${(minutes / scale) * 100}%` }}
      />
    </div>
  )
}

/** Explica per què no hi ha solució amb les dades del motor, sense refer cap càlcul. */
export function CausePanel({ cause, visitName }: { cause: InfeasibilityCause; visitName: string }) {
  const visit = text.visit(visitName)
  const possible = cause.days.filter((day) => day.available)
  const scale = Math.max(cause.needed_min, cause.available_min) * 1.1
  const ruleNames = cause.rules.map((rule) => (text.ruleName[rule] ? `${rule} (${text.ruleName[rule]})` : rule))
  return (
    <>
      <div className="grid grid-cols-2 gap-10 rounded-panel border border-critical px-7 py-6">
        <section>
          <h2 className="text-section">{text.daysTitle(possible.length, visit)}</h2>
          <p className="mt-3 text-ink-soft">
            {text.window(formatDayRange(cause.window.from, cause.window.to))}{' '}
            {possible.length === 1 && text.onlyDay(cause.participant_id, formatDayLong(possible[0]!.date))}
          </p>
          <ul className="mt-4 grid auto-cols-fr grid-flow-col gap-1.5">
            {cause.days.map((day) => (
              <li
                key={day.date}
                className={cn(
                  'flex flex-col items-center rounded-control border py-2 text-small',
                  day.available
                    ? 'border-brand bg-brand-soft text-brand-strong'
                    : 'border-unavailable bg-unavailable text-ink-soft',
                )}
              >
                <span>{formatWeekday(day.date)}</span>
                <span className="text-section">{Number(day.date.slice(8))}</span>
                <span>{day.available ? text.canCome : text.cannotCome}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-section">{possible.length === 1 ? text.timeTitleOneDay : text.timeTitle}</h2>
          <p className="mt-3 text-ink-soft">
            {text.timeDetail(visit, cause.needed_min, cause.participant_id, cause.daily_max_min)}
          </p>
          <Bar
            label={cause.available_min === cause.daily_max_min ? text.dailyMax(cause.participant_id) : text.available}
            minutes={cause.available_min}
            scale={scale}
            over={false}
          />
          <Bar
            label={text.needed}
            minutes={cause.needed_min}
            scale={scale}
            over={cause.needed_min > cause.available_min}
          />
        </section>
      </div>
      <p className="mt-6 text-small text-ink-soft">
        {text.rules(ruleNames)} {cause.resource_id && text.resource(cause.resource_id)}
      </p>
    </>
  )
}
