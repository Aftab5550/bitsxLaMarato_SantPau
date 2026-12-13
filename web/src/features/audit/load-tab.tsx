import { useAgenda } from '@/api/agenda'
import type { AgendaResponse } from '@/api/contract'
import { useSession } from '@/app/session'
import { LoadingState, QueryView } from '@/components/data-states'
import { availableRanges, freeRanges, gaps, type Range } from '@/features/agenda/layout'
import { ca } from '@/i18n/ca'
import { addDays, dayOf, formatDayRange, minutesBetween } from '@/lib/dates'
import { cn } from '@/lib/utils'

const DAYS = 28
const MARGIN_MIN = 10
const text = ca.audit.load

const minutes = (ranges: readonly Range[]) => ranges.reduce((sum, { start, end }) => sum + minutesBetween(start, end), 0)

/** Hores de servei i ocupades (amb el marge de 10 minuts) de cada professional i equip. Les bloquejades no són de servei. */
function loadOf({ resources, slots, blocks, appointments }: AgendaResponse) {
  return resources
    .filter(({ kind }) => kind !== 'space')
    .map(({ id, name }) => {
      const own = slots.filter((slot) => slot.resource_id === id)
      const closed = blocks.filter((block) => block.resource_id === id).sort((a, b) => a.start.localeCompare(b.start))
      const busy = appointments.filter((item) => item.status !== 'cancelled' && item.resource_ids.includes(id))
      const begin = own.map(({ start }) => start).sort()[0] ?? ''
      const total = minutes(availableRanges(own).flatMap((range) => gaps(closed, range)))
      const free = minutes(freeRanges(own, busy, MARGIN_MIN, begin, 1).flatMap((range) => gaps(closed, range)))
      return { id, name, total, used: Math.max(0, total - free) }
    })
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.used / b.total - a.used / a.total)
}

export function LoadTab() {
  const { now } = useSession()
  const from = dayOf(now)
  const to = addDays(from, DAYS - 1)
  const agenda = useAgenda({ from, to })
  return (
    <QueryView query={agenda} loading={<LoadingState rows={8} />}>
      {(data) => (
        <>
          <p className="mb-3 text-small text-ink-soft">{text.period(formatDayRange(from, to))}</p>
          <table aria-label={text.title} className="w-full text-left text-small">
            <thead className="text-ink-soft">
              <tr className="border-b border-line">
                <th className="w-48 py-2 pr-3 font-normal">{text.resource}</th>
                <th className="py-2 pr-3 font-normal">{text.use}</th>
                <th className="w-44 py-2 text-right font-normal">{text.hours}</th>
              </tr>
            </thead>
            <tbody>
              {loadOf(data).map(({ id, name, used, total }) => {
                const percent = Math.round((used / total) * 100)
                return (
                  <tr key={id} className="border-b border-line last:border-b-0">
                    <th scope="row" className="py-2.5 pr-3 text-item">{name}</th>
                    <td className="py-2.5 pr-3">
                      <span className="flex items-center gap-3">
                        <span aria-hidden className="h-2.5 flex-1 overflow-hidden rounded-full bg-unavailable">
                          <span className={cn('block h-full', percent >= 90 ? 'bg-warning' : 'bg-brand')} style={{ width: `${percent}%` }} />
                        </span>
                        <span className="w-12 text-right font-semibold">{percent} %</span>
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-ink-soft">{text.of(Math.round(used / 60), Math.round(total / 60))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </QueryView>
  )
}
