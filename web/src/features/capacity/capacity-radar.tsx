import type { CapacityResource, CapacityWeek } from '@/api/contract'
import { CapacitySlot } from '@/components/capacity-slot'
import { ca } from '@/i18n/ca'
import { formatDayMonthShort, weekdayName } from '@/lib/dates'
import { formatList, upperFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { isFull, mainActivity } from './summary'

const text = ca.capacity
/** Amb més forats per setmana, els noms no hi caben: es pinten caselles petites. */
const MAX_LABELLED = 4

interface CapacityRadarProps {
  resources: readonly CapacityResource[]
  activityName: (activityId: string) => string
}

export function CapacityRadar({ resources, activityName }: CapacityRadarProps) {
  return (
    <div className="overflow-x-auto rounded-panel border border-line px-5">
      <div className="min-w-220 divide-y divide-line">
        {resources.map((resource) => (
          <ResourceWeeks key={resource.resource_id} resource={resource} activityName={activityName} />
        ))}
      </div>
    </div>
  )
}

function ResourceWeeks({ resource, activityName }: { resource: CapacityResource; activityName: (id: string) => string }) {
  const labelled = resource.weeks.every((week) => week.total_slots <= MAX_LABELLED)
  const main = mainActivity(resource)
  // "PET tau" al costat de "PET 1" queda en "tau".
  const label = ({ participant_id, activity_id }: CapacityWeek['used'][number]) =>
    activity_id === main ? participant_id : `${participant_id} ${activityName(activity_id).split(' ').at(-1)}`
  return (
    <section aria-label={text.weeks(resource.name)} className="flex gap-3 py-4">
      <div className="w-28 shrink-0">
        <h2 className="text-section">{resource.name}</h2>
        <p className="mt-1 text-small text-ink-soft">{upperFirst(formatList(resource.weekdays.map(weekdayName)))}</p>
      </div>
      <ul className="grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-3">
        {resource.weeks.map((week) => {
          const full = isFull(week)
          // Una franja tancada pot deixar més cites que forats: s'han de veure totes.
          const boxes = Math.max(week.total_slots, week.used.length)
          return (
            <li key={week.week_start} className="min-w-0">
              <p className="mb-2 flex justify-between text-small whitespace-nowrap">
                <span className="text-ink-soft">{formatDayMonthShort(week.week_start)}</span>
                <span className={cn('font-semibold', full && 'text-critical')}>
                  {text.used(week.used.length, week.total_slots)}
                </span>
              </p>
              {labelled ? (
                <div className="flex flex-col gap-1">
                  {Array.from({ length: boxes }, (_, index) => {
                    const used = week.used[index]
                    return (
                      <CapacitySlot
                        key={index}
                        state={used ? (used.at_risk ? 'risk' : 'used') : 'free'}
                        label={used && label(used)}
                      />
                    )
                  })}
                </div>
              ) : (
                <>
                  <p className="sr-only">{text.usedBy(week.used.map(label))}</p>
                  <div aria-hidden className="grid grid-cols-4 gap-1">
                    {Array.from({ length: boxes }, (_, index) => {
                      const used = week.used[index]
                      return (
                        <span
                          key={index}
                          title={used ? label(used) : text.free}
                          className={cn(
                            'h-3 rounded-[3px] border',
                            !used && 'border-dashed border-line-strong',
                            used && (used.at_risk ? 'border-critical bg-critical' : 'border-brand bg-brand'),
                          )}
                        />
                      )
                    })}
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
