import { useState } from 'react'
import { useAgenda } from '@/api/agenda'
import { useSession } from '@/app/session'
import { LoadingState, QueryView } from '@/components/data-states'
import { ResourceAvailability } from '@/features/agenda/resource-availability'
import { addDays, dayOf, formatDayShort, startOfWeek } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** La mateixa disponibilitat d'equips i sales de l'Agenda, amb dies laborables de dues setmanes. */
export function DayAvailability() {
  const { now } = useSession()
  const today = dayOf(now)
  const monday = startOfWeek(today)
  const days = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11].map((n) => addDays(monday, n))
  const [day, setDay] = useState(days.includes(today) ? today : days[0]!)
  const agenda = useAgenda({ from: monday, to: addDays(monday, 13) })
  return (
    <section className="mb-8" aria-label="Disponibilitat d’equips i sales per dia">
      <h2 className="mb-1 text-section">Disponibilitat del dia i avaries</h2>
      <p className="mb-3 text-small text-ink-soft">Igual que a l’Agenda, fulla «Equips i sales». Trieu el dia per veure’n la disponibilitat i marcar una avaria.</p>
      <nav aria-label="Dies" className="mb-3 flex flex-wrap gap-1.5">
        {days.map((date) => (
          <button
            key={date}
            type="button"
            aria-current={date === day ? 'date' : undefined}
            onClick={() => setDay(date)}
            className={cn(
              'h-8 rounded-control border border-line px-3 text-small hover:border-line-strong',
              date === day && 'border-brand bg-brand-soft font-semibold text-brand-strong',
            )}
          >
            {formatDayShort(date)}
          </button>
        ))}
      </nav>
      <QueryView query={agenda} loading={<LoadingState rows={4} />}>
        {(data) => <ResourceAvailability data={data} day={day} collapsible={false} />}
      </QueryView>
    </section>
  )
}
