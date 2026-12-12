import { useAgenda } from '@/api/agenda'
import type { Appointment, Resource } from '@/api/contract'
import { useActivityNames } from '@/api/studies'
import { useSession } from '@/app/session'
import { useStudyFilter } from '@/app/study-filter'
import { QueryView } from '@/components/data-states'
import { StatusTag, type Tone } from '@/components/status-tag'
import { ca } from '@/i18n/ca'
import { dayOf, formatTime } from '@/lib/dates'
import { formatList } from '@/lib/text'

function status(appointment: Appointment): { tone: Tone; label: string } {
  if (appointment.conflict) return { tone: 'critical', label: ca.appointment.conflict }
  const label = ca.appointment[appointment.status]
  if (appointment.status === 'done' || appointment.status === 'confirmed') return { tone: 'confirmed', label }
  return { tone: appointment.status === 'cancelled' ? 'neutral' : 'info', label }
}

/** El professional o l'equip. Les sales no hi caben i no fan falta aquí. */
const mainResource = (appointment: Appointment, resources: readonly Resource[]) =>
  resources.find((item) => appointment.resource_ids.includes(item.id) && item.kind !== 'space')?.name

export function TodayPanel() {
  const { now } = useSession()
  const { studyId } = useStudyFilter()
  const activityName = useActivityNames()
  const today = dayOf(now)
  const agenda = useAgenda({ from: today, to: today, studyId })
  return (
    <section>
      <h2 className="text-section">{ca.control.today}</h2>
      <QueryView
        query={agenda}
        isEmpty={(data) => data.appointments.length === 0}
        empty={<p className="mt-2 text-small text-ink-soft">{ca.control.todayEmpty}</p>}
      >
        {({ appointments, resources }) => (
          <>
            <p className="mt-2 text-small text-ink-soft">
              {ca.control.todaySummary(
                appointments.length,
                formatList([...new Set(appointments.map((item) => item.participant_id))].sort()),
              )}
            </p>
            <ul className="mt-3 flex flex-col gap-3">
              {[...appointments]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map((item) => {
                  const { tone, label } = status(item)
                  return (
                    <li key={item.id} className="flex items-start gap-3">
                      <span className="w-10 shrink-0 text-item">{formatTime(item.start)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-item">{activityName(item.study_id, item.activity_id)}</p>
                        <p className="text-small text-ink-soft">{mainResource(item, resources)}</p>
                      </div>
                      <StatusTag tone={tone}>{label}</StatusTag>
                    </li>
                  )
                })}
            </ul>
          </>
        )}
      </QueryView>
    </section>
  )
}
