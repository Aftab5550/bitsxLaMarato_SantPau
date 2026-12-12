import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { PortalVisitState, PortalVisitSummary } from '@/api/portal-contract'
import { addDays, isoWeekday } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { BigButton, VisitState } from './components'
import { STATES } from './states'
import { text } from './text'

const WEEKDAYS = ['Dl', 'Dt', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg']

/** Cada dia amb visita porta icona i color, i la llegenda diu què vol dir. */
export function MonthCalendar({ visits, today }: { visits: readonly PortalVisitSummary[]; today: string }) {
  const months = [today, ...visits.map((visit) => visit.date)].map((date) => date.slice(0, 7)).sort()
  const [month, setMonth] = useState(today.slice(0, 7))
  const start = `${month}-01`
  const days = Array.from({ length: 31 }, (_, index) => addDays(start, index)).filter((day) => day.startsWith(month))
  const inMonth = visits.filter((visit) => visit.date.startsWith(month))
  const states = [...new Set(inMonth.map((visit) => visit.state))]
  return (
    <section aria-labelledby="mes" className="@container mt-5">
      <div className="flex items-center justify-between gap-2 @max-[16rem]:flex-wrap">
        <BigButton
          variant="secondary"
          className="w-14 px-0"
          aria-label={text.visits.previousMonth}
          disabled={month <= months[0]!}
          onClick={() => setMonth(addDays(start, -1).slice(0, 7))}
        >
          <ChevronLeft aria-hidden />
        </BigButton>
        <h2 id="mes" aria-live="polite" className="min-w-0 flex-1 text-center text-portal-lead font-semibold @max-[16rem]:order-first @max-[16rem]:basis-full">
          {text.visits.month(start)}
        </h2>
        <BigButton
          variant="secondary"
          className="w-14 px-0"
          aria-label={text.visits.nextMonth}
          disabled={month >= months.at(-1)!}
          onClick={() => setMonth(addDays(start, 31).slice(0, 7))}
        >
          <ChevronRight aria-hidden />
        </BigButton>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <span key={day} aria-hidden className="flex justify-center text-portal-tab font-semibold whitespace-nowrap text-ink-soft">{day}</span>
        ))}
        {days.map((day, index) => (
          <Day
            key={day}
            day={day}
            column={index === 0 ? isoWeekday(day) : undefined}
            today={day === today}
            state={inMonth.find((visit) => visit.date === day)?.state}
          />
        ))}
      </div>
      {states.length > 0 ? (
        <>
          <p className="mt-4">{text.visits.touch}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {states.map((state) => (
              <li key={state}>
                <VisitState state={state} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-4">{text.visits.noneInMonth}</p>
      )}
    </section>
  )
}

interface DayProps { day: string; column: number | undefined; today: boolean; state: PortalVisitState | undefined }

function Day({ day, column, today, state }: DayProps) {
  const cell = cn('flex min-h-14 flex-col items-center justify-center rounded-control', today && 'ring-2 ring-ink')
  const style = { gridColumnStart: column }
  const number = Number(day.slice(8))
  if (!state) return <span style={style} className={cn(cell, 'text-ink-soft')}>{number}</span>
  const { icon: Icon, className } = STATES[state]
  return (
    <Link
      to={`/pacient/visites/${day}`}
      style={style}
      aria-label={text.visits.dayLabel(day, state)}
      className={cn(cell, 'border-2 border-current font-semibold', className)}
    >
      {number}
      <Icon className="size-5" strokeWidth={2.5} aria-hidden />
    </Link>
  )
}
