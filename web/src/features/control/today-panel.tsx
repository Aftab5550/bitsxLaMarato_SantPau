import { patientLabel } from '@/lib/patients'
import { useAgenda } from '@/api/agenda'
import type { Appointment, Resource } from '@/api/contract'
import { useActivityNames } from '@/api/studies'
import { useSession } from '@/app/session'
import { useStudyFilter } from '@/app/study-filter'
import { AppointmentStatus } from '@/components/appointment-status'
import { QueryView } from '@/components/data-states'
import { ca } from '@/i18n/ca'
import { dayOf, formatTime } from '@/lib/dates'
import { formatList } from '@/lib/text'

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
                formatList([...new Set(appointments.map((item) => patientLabel(item.participant_id)))].sort()),
              )}
            </p>
            <ul className="mt-3 flex flex-col gap-3">
              {[...appointments]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map((item) => (
                  <li key={item.id} className="flex items-start gap-3">
                    <span className="w-10 shrink-0 text-item">{formatTime(item.start)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-item">{activityName(item.study_id, item.activity_id)}</p>
                      <p className="text-small text-ink-soft">{mainResource(item, resources)}</p>
                    </div>
                    <AppointmentStatus appointment={item} />
                  </li>
                ))}
            </ul>
          </>
        )}
      </QueryView>
    </section>
  )
}
