import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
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
import { HistoryTab, NoticesTab, RecordsTab } from './participant-tabs'
import { Timeline } from './timeline'
import { VisitHistory } from './visit-history'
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

/** La visita i la secció oberta viuen a l'adreça: es poden recarregar i enllaçar. */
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
  const visitId = params.get('visita') ?? participant.progress.current
  const view = params.get('vista')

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
          visitId={visitId}
          onVisit={(id) => set('visita', id)}
        />
      </section>
      {/* Cada secció fa la seva petició en obrir-se. Les que el rol no pot demanar no surten. */}
      <div className="mt-6 border-b border-line">
        {can('messages:view') && (
          <Folded key={`missatges-${view === 'missatges'}`} title={text.tabs.messages} open={view === 'missatges'}>
            <MessagesTab participantId={participant.id} />
          </Folded>
        )}
        <Folded key={`visites-${view === 'visites'}`} title={text.tabs.visits} open={view === 'visites'}>
          <VisitHistory participant={participant} study={study} selected={visitId} onSelect={(id) => set('visita', id)} />
        </Folded>
        <Folded key={`clinic-${view === 'clinic'}`} title={text.tabs.records} open={view === 'clinic'}>
          <RecordsTab participant={participant} study={study} />
        </Folded>
        {can('view:audit') && (
          <Folded key={`historial-${view === 'historial'}`} title={text.tabs.history} open={view === 'historial'}>
            <HistoryTab participantId={participant.id} />
          </Folded>
        )}
      </div>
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

/** Secció plegada. Si l'adreça la demana, s'obre i es porta a la vista. */
function Folded({ title, open, children }: { title: string; open: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open)
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (open) ref.current?.scrollIntoView?.({ block: 'start' })
  }, [open])
  return (
    <details ref={ref} open={shown} onToggle={(event) => setShown(event.currentTarget.open)} className="group border-t border-line">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-section hover:text-brand-action [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4.5 shrink-0 text-ink-soft group-open:rotate-90" aria-hidden />
        {title}
      </summary>
      {shown && <div className="pb-5">{children}</div>}
    </details>
  )
}
