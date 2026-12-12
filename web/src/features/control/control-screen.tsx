import { useAgenda } from '@/api/agenda'
import type { ParticipantSummary } from '@/api/contract'
import { useIncidents } from '@/api/incidents'
import { useParticipants } from '@/api/participants'
import { useCan, useSession } from '@/app/session'
import { useStudyFilter } from '@/app/study-filter'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { IncidentList } from '@/features/incidents/incident-row'
import { ParticipantsTable } from '@/features/participants/participants-table'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayTime } from '@/lib/dates'
import { PetPanel } from './pet-panel'
import { urgentText } from './summaries'
import { TodayPanel } from './today-panel'

function nextAppointment(participants: readonly ParticipantSummary[] = []): string | null {
  const next = participants
    .flatMap((item) => (item.next_appointment ? [{ id: item.id, start: item.next_appointment.start }] : []))
    .sort((a, b) => a.start.localeCompare(b.start))[0]
  return next ? ca.control.nextAppointment(`${formatDayTime(next.start)}, ${next.id}`) : null
}

export function ControlScreen() {
  const { now, open_incidents } = useSession()
  const can = useCan()
  const { studyId } = useStudyFilter()
  const incidents = useIncidents()
  const participants = useParticipants({ studyId })
  const agenda = useAgenda({ from: dayOf(now) })

  const detail =
    open_incidents > 0
      ? urgentText(incidents.data ?? [], agenda.data?.appointments ?? [], now)
      : nextAppointment(participants.data)

  const summary = (list: ParticipantSummary[]) =>
    ca.control.participantsSummary(
      list.filter((item) => item.phase === 'screening').length,
      list.filter((item) => item.reviewed && dayOf(item.reviewed.at) === dayOf(now)).length,
    )

  return (
    <Screen
      name={ca.nav.control}
      panelLabel={ca.control.sideLabel}
      panel={
        <>
          <TodayPanel />
          <PetPanel />
        </>
      }
    >
      {/* L'espai es reserva perquè la pantalla no salti quan arriba el text. */}
      <ScreenTitle detail={detail ?? ' '}>
        {ca.control.title(open_incidents, can('incident:decide'))}
      </ScreenTitle>

      <section aria-label={ca.control.incidents}>
        <QueryView
          query={incidents}
          loading={<LoadingState rows={3} />}
          isEmpty={(list) => list.length === 0}
          empty={<EmptyState title={ca.control.noIncidents} />}
        >
          {(list) => <IncidentList incidents={list} />}
        </QueryView>
      </section>

      <section className="mt-7">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-section">{ca.control.participants}</h2>
          {participants.data && <p className="text-small text-ink-soft">{summary(participants.data)}</p>}
        </div>
        <QueryView
          query={participants}
          loading={<LoadingState rows={8} />}
          isEmpty={(list) => list.length === 0}
          empty={<EmptyState title={ca.control.noParticipants} />}
        >
          {(list) => <ParticipantsTable participants={list} />}
        </QueryView>
      </section>
    </Screen>
  )
}
