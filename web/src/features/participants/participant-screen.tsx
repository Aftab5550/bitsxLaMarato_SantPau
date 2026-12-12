import type { ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router'
import type { Participant, Study } from '@/api/contract'
import { useParticipant } from '@/api/participants'
import { useStudy } from '@/api/studies'
import { useCan } from '@/app/session'
import { ErrorState, LoadingState } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { StatusTag } from '@/components/status-tag'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ca } from '@/i18n/ca'
import { formatDayMonth, formatDayRange } from '@/lib/dates'
import { MessagesTab } from './messages-tab'
import { HistoryTab, NoticesTab, RecordsTab, ResultsTab } from './participant-tabs'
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

  // Cada pestanya fa la seva petició: les que el rol no pot demanar no surten.
  const tabs = [
    {
      id: 'visites',
      label: text.tabs.visits,
      content: (
        <VisitTab
          participant={participant}
          study={study}
          visitId={params.get('visita') ?? participant.progress.current}
          onVisit={(id) => set('visita', id)}
        />
      ),
    },
    { id: 'resultats', label: text.tabs.results, content: <ResultsTab participant={participant} study={study} /> },
    ...(can('view:incidents')
      ? [{ id: 'avisos', label: text.tabs.notices, content: <NoticesTab participantId={participant.id} /> }]
      : []),
    ...(can('messages:view')
      ? [{ id: 'missatges', label: text.tabs.messages, content: <MessagesTab participantId={participant.id} /> }]
      : []),
    { id: 'clinic', label: text.tabs.records, content: <RecordsTab participant={participant} study={study} /> },
    ...(can('view:audit')
      ? [{ id: 'historial', label: text.tabs.history, content: <HistoryTab participantId={participant.id} /> }]
      : []),
  ]
  const tab = tabs.find((item) => item.id === params.get('vista')) ?? tabs[0]!

  return (
    <Screen name={participant.id}>
      <ScreenTitle back={BACK} className="mb-2">
        <span className="flex items-center gap-3">
          {participant.id}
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
      <Tabs value={tab.id} onValueChange={(value) => set('vista', value)} className="mt-4">
        <TabsList aria-label={participant.id}>
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((item) => (
          <TabsContent key={item.id} value={item.id} className="pt-5">
            {item.content}
          </TabsContent>
        ))}
      </Tabs>
    </Screen>
  )
}
