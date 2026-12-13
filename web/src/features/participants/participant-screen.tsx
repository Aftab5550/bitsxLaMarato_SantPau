import type { ReactNode } from 'react'
import { patientName } from '@/lib/patients'
import { useParams, useSearchParams } from 'react-router'
import type { Participant, Study } from '@/api/contract'
import { useParticipant } from '@/api/participants'
import { useStudy } from '@/api/studies'
import { useCan } from '@/app/session'
import { ErrorState, LoadingState } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { StatusTag } from '@/components/status-tag'
import { useIncidents } from '@/api/incidents'
import { ca } from '@/i18n/ca'
import { formatDayMonth, formatDayRange } from '@/lib/dates'
import { MessagesTab } from './messages-tab'
import { NoticesTab } from './participant-tabs'
import { Timeline } from './timeline'
import { VisitTab } from './visit-tab'

const text = ca.participant
const BACK = { to: '/participants', label: ca.nav.participants }

export function ParticipantScreen() {
  const { id } = useParams() as { id: string }
  const participant = useParticipant(id)
  const study = useStudy(participant.data?.study_id)
  if (participant.data && study.data) return <Loaded key={id} participant={participant.data} study={study.data} />
  const failed = participant.isError ? participant : study.isError ? study : null
  return (
    <Screen name={id}>
      <ScreenTitle back={BACK}>{id}</ScreenTitle>
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : (
        <LoadingState rows={8} />
      )}
    </Screen>
  )
}

function facts(participant: Participant, study: Study): { label: string; value: ReactNode }[] {
  const { d0, d0_range: range, tau } = participant
  const possible = formatDayRange(range.min, range.max)
  return [
    { label: text.facts.study, value: text.studyVersion(study.name, participant.protocol_version) },
    { label: text.facts.phase, value: ca.participantList.phase[participant.phase] },
    { label: text.facts.d0, value: d0 ? text.d0(formatDayMonth(d0), possible) : text.noD0(possible) },
    {
      label: text.facts.tau,
      value: !tau.eligible ? text.tau.notEligible : tau.accepted ? text.tau.accepted : text.tau.refused,
    },
    { label: text.facts.max, value: text.minutes(participant.max_active_min_per_day) },
    {
      label: text.facts.companion,
      value: participant.needs_companion_for_memory_tests ? text.companion.yes : text.companion.no,
    },
  ]
}

/** La pestanya i la visita viuen a l'adreça: es poden recarregar i enllaçar. */
function Loaded({ participant, study }: { participant: Participant; study: Study }) {
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const set = (key: string, value: string) =>
    setParams(
      (current) => {
        current.set(key, value)
        return current
      },
      { replace: true },
    )
  const conflicts = participant.appointments.filter((item) => item.conflict).length
  const requests = participant.appointments.filter((item) => item.change_requested).length

  return (
    <Screen name={participant.id}>
      <ScreenTitle back={BACK} className="mb-2">
        <span className="flex items-center gap-3">
          {participant.id}
          {patientName(participant.id) && <span className="font-normal text-ink-soft">{patientName(participant.id)}</span>}
          {conflicts > 0 && <StatusTag tone="critical">{text.conflicts(conflicts)}</StatusTag>}
          {requests > 0 && <StatusTag tone="pending">{text.requests(requests)}</StatusTag>}
        </span>
      </ScreenTitle>
      <dl className="mb-5 flex flex-wrap gap-x-9 gap-y-2">
        {facts(participant, study).map((fact) => (
          <div key={fact.label}>
            <dt className="text-small text-ink-soft">{fact.label}</dt>
            <dd className="text-item">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <Timeline participant={participant} study={study} />
      {/* Tot en una sola pàgina, per ordre: avisos, la visita amb les seves proves i el registre, i la resta plegat. */}
      {can('view:incidents') && <NoticesSection participantId={participant.id} />}
      <section className="mt-5">
        <VisitTab
          participant={participant}
          study={study}
          visitId={params.get('visita') ?? participant.progress.current}
          onVisit={(id) => set('visita', id)}
        />
      </section>
      {can('messages:view') && (
        <section className="mt-5">
          <h2 className="mb-2 text-section">{text.tabs.messages}</h2>
          <MessagesTab participantId={participant.id} />
        </section>
      )}
    </Screen>
  )
}

/** Avisos i peticions del pacient: només surt si n'hi ha. */
function NoticesSection({ participantId }: { participantId: string }) {
  const incidents = useIncidents()
  const count = incidents.data?.filter((item) => item.affected_participants.includes(participantId)).length ?? 0
  if (count === 0) return null
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-section">{text.tabs.notices}</h2>
      <NoticesTab participantId={participantId} />
    </section>
  )
}
