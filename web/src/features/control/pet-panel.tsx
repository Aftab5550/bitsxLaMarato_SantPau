import { Link } from 'react-router'
import { useCapacity } from '@/api/capacity'
import { useSession } from '@/app/session'
import { QueryView } from '@/components/data-states'
import { Button } from '@/components/ui/button'
import { isFull } from '@/features/capacity/summary'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayMonth, formatDayMonthShort } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { petTitle } from './summaries'

const PET = 'PET01'
const WEEKS = 5

export function PetPanel() {
  const { now } = useSession()
  const capacity = useCapacity({ from: dayOf(now), weeks: WEEKS })
  return (
    <section className="mt-9">
      <QueryView query={capacity}>
        {({ resources, risks }) => {
          const weeks = resources.find((item) => item.resource_id === PET)?.weeks ?? []
          const nextFree = risks.find((item) => item.resource_id === PET)?.next_free_date
          return (
            <>
              <h2 className="text-section">{petTitle(weeks, now)}</h2>
              {nextFree && (
                <p className="mt-2 text-small text-ink-soft">{ca.control.petNextFree(formatDayMonth(nextFree))}</p>
              )}
              <ul className="mt-2 flex flex-col">
                {weeks.map((week) => (
                  <li key={week.week_start} className="flex h-7.5 items-center text-small">
                    <span className="w-16 shrink-0">{formatDayMonthShort(week.week_start)}</span>
                    <span aria-hidden className="flex flex-1 gap-1">
                      {Array.from({ length: week.total_slots }, (_, index) => (
                        <span
                          key={index}
                          className={cn(
                            'h-3.5 w-8.5 rounded-[3px]',
                            index >= week.used.length
                              ? 'border border-dashed border-line-strong bg-surface'
                              : isFull(week)
                                ? 'bg-critical'
                                : 'bg-brand',
                          )}
                        />
                      ))}
                    </span>
                    <span className={cn('font-semibold', isFull(week) ? 'text-critical' : 'text-ink-soft')}>
                      {ca.control.slots(week.used.length, week.total_slots)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )
        }}
      </QueryView>
      <Button asChild variant="quiet" className="mt-2">
        <Link to="/capacitat">{ca.control.openCapacity}</Link>
      </Button>
    </section>
  )
}
