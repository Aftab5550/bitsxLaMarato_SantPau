import { useState } from 'react'
import { Link, useParams } from 'react-router'
import type { Alternative, Incident } from '@/api/contract'
import { useIncident, useRecalculate } from '@/api/incidents'
import { useParticipants } from '@/api/participants'
import { useActivityNames, useStudy } from '@/api/studies'
import { useFocusOnChange } from '@/app/focus'
import { useCan } from '@/app/session'
import { ActionError, EmptyState, ErrorState, LoadingState } from '@/components/data-states'
import { DetailList } from '@/components/detail-list'
import { Screen, ScreenTitle } from '@/components/screen'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { formatDayFull, formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { AlternativeChanges, AlternativeComparison } from './alternatives'
import { CausePanel } from './cause-panel'
import { DecisionForm } from './decision-form'
import { SuggestedActions } from './suggested-actions'

const text = ca.incident
const BACK = { to: '/imprevistos', label: ca.incidents.title }

export function IncidentScreen() {
  const { id = '' } = useParams()
  const incident = useIncident(id)
  if (incident.data) return <LoadedIncident key={id} incident={incident.data} />
  return (
    <Screen name={ca.titles.incident}>
      <ScreenTitle back={BACK}>{ca.titles.incident}</ScreenTitle>
      {incident.isError ? (
        <ErrorState error={incident.error} onRetry={() => void incident.refetch()} />
      ) : (
        <LoadingState rows={6} />
      )}
    </Screen>
  )
}

/** L'imprevist no diu de quin estudi és: se sap pels participants afectats. */
function useIncidentStudy(incident: Incident): string | undefined {
  const participants = useParticipants()
  return participants.data?.find((item) => incident.affected_participants.includes(item.id))?.study_id
}

/** Nom de la prova si totes les cites que es mouen són de la mateixa. */
function sharedActivity(alternatives: readonly Alternative[], activityName: (id: string) => string): string | null {
  const [only, ...others] = new Set(alternatives.flatMap((item) => item.changes.map((change) => change.activity_id)))
  return only !== undefined && others.length === 0 ? activityName(only) : null
}

function LoadedIncident({ incident }: { incident: Incident }) {
  const can = useCan()
  const decides = can('incident:decide')
  const [chosenId, setChosenId] = useState<string>()
  const studyId = useIncidentStudy(incident)
  const nameOf = useActivityNames()
  const activityName = (activityId: string) => (studyId ? nameOf(studyId, activityId) : activityId)

  const { alternatives, status } = incident
  const pending = status === 'pending_decision'
  // En decidir, la barra amb els botons desapareix.
  useFocusOnChange(pending)
  const selected = pending ? (alternatives.find((item) => item.id === chosenId) ?? alternatives[0]) : undefined
  const canReject = pending && (selected !== undefined || incident.type === 'participant_request')

  return (
    <Screen
      name={incident.title}
      fit
      footer={decides && canReject && <DecisionForm incident={incident} alternative={selected} />}
    >
      <ScreenTitle
        back={BACK}
        detail={selected ? `${text.moveCount(selected.changes.length)} ${text.unchanged(decides)}` : incident.detail}
      >
        {incident.title}
      </ScreenTitle>
      <RequestDetail incident={incident} withReason={selected !== undefined} />

      {selected && (
        <>
          <AlternativeComparison
            alternatives={alternatives}
            activity={sharedActivity(alternatives, activityName)}
            selectedId={selected.id}
            onSelect={setChosenId}
          />
          <AlternativeChanges alternative={selected} calculated={incident.calculated} activityName={activityName} />
        </>
      )}
      {pending && !selected && <NoAlternatives incident={incident} />}
      {status === 'calculating' && <Calculating />}
      {status === 'expired' && (
        <div role="status">
          <EmptyState title={text.expired} detail={text.expiredDetail} action={<Recalculate id={incident.id} />} />
        </div>
      )}
      {status === 'no_solution' && <NoSolution incident={incident} studyId={studyId} />}
      {(status === 'resolved' || status === 'rejected') && <Decided incident={incident} activityName={activityName} />}
    </Screen>
  )
}

/** El que ha escrit el participant. El motiu ja surt sota el títol quan no hi ha alternatives. */
function RequestDetail({ incident, withReason }: { incident: Incident; withReason: boolean }) {
  const note = incident.request?.note
  if (!incident.request || (!withReason && !note)) return null
  return (
    <div className="mb-4 short:mb-2">
      {withReason && <p>{incident.detail}</p>}
      {note && <p className="break-words text-ink-soft">{text.participantNote(note)}</p>}
    </div>
  )
}

function Calculating() {
  return (
    <section>
      <div role="status">
        <h2 className="text-section">{text.calculating}</h2>
        <p className="mt-1 mb-4 text-ink-soft">{text.calculatingDetail}</p>
      </div>
      <LoadingState rows={4} />
    </section>
  )
}

function Recalculate({ id }: { id: string }) {
  const can = useCan()
  const recalculate = useRecalculate(id)
  if (!can('incident:decide')) return null
  return (
    <>
      <Button disabled={recalculate.isPending} onClick={() => recalculate.mutate()}>
        {text.recalculate}
      </Button>
      <ActionError error={recalculate.error} />
    </>
  )
}

function NoAlternatives({ incident }: { incident: Incident }) {
  if (incident.suggested_actions.length > 0 || incident.action === 'send_reminder') {
    return (
      <>
        <SuggestedActions incident={incident} />
        {incident.type === 'participant_request' && (
          <div className="mt-5">
            <p className="mb-3 text-ink-soft">{text.noAlternativesDetail}</p>
            <OpenAgenda incident={incident} />
          </div>
        )}
      </>
    )
  }
  return (
    <EmptyState
      title={text.noAlternatives}
      detail={text.noAlternativesDetail}
      action={<OpenAgenda incident={incident} />}
    />
  )
}

/** Si és una petició, obre l'agenda el dia de la visita. */
function OpenAgenda({ incident }: { incident: Incident }) {
  const date = incident.request?.visit_date
  return (
    <Button asChild variant="secondary">
      <Link to={date ? `/agenda?dia=${date}&per=participant` : '/agenda'}>{text.openAgenda}</Link>
    </Button>
  )
}

function NoSolution({ incident, studyId }: { incident: Incident; studyId: string | undefined }) {
  const { cause } = incident
  const study = useStudy(studyId)
  if (!cause) {
    return <EmptyState title={text.noFit} detail={text.noAlternativesDetail} action={<Recalculate id={incident.id} />} />
  }
  const visit = study.data?.visits.find((item) => item.id === cause.visit_id)
  return (
    <>
      {visit || study.isError ? (
        <CausePanel cause={cause} visitName={visit?.name ?? cause.visit_id} />
      ) : (
        <LoadingState rows={4} />
      )}
      <SuggestedActions incident={incident} />
    </>
  )
}

function Decided({ incident, activityName }: { incident: Incident; activityName: (id: string) => string }) {
  const { decision } = incident
  const approved = incident.status === 'resolved'
  const chosen = incident.alternatives.find((item) => item.id === decision?.alternative_id)
  const cancelled = incident.request?.status === 'cancelled'
  const outcome = !approved ? text.rejected : cancelled ? text.cancelled : chosen ? text.approved : text.movedByHand
  return (
    <>
      <section className="rounded-panel border border-line bg-page px-6 py-5">
        <div role="status">
          <StatusTag tone={approved ? 'confirmed' : 'neutral'}>{outcome}</StatusTag>
          {cancelled && <p className="mt-2 text-ink-soft">{text.cancelledDetail}</p>}
          {!approved && (
            <p className="mt-2 text-ink-soft">
              {incident.type === 'participant_request' ? text.rejectedRequestDetail : text.rejectedDetail}
            </p>
          )}
        </div>
        {decision && (
          <div className="mt-4">
            <DetailList
              items={[
                { label: text.decision.by, value: decision.by },
                { label: text.decision.at, value: `${upperFirst(formatDayFull(decision.at))}, ${formatTime(decision.at)}` },
                ...(chosen ? [{ label: text.decision.chosen, value: text.priority[chosen.priority] }] : []),
                { label: text.decision.reason, value: decision.reason },
              ]}
            />
          </div>
        )}
        <div className="mt-5 flex gap-3">
          <Button asChild>
            <Link to="/registre">{text.openAudit}</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/">{text.backToControl}</Link>
          </Button>
        </div>
      </section>
      {chosen && <AlternativeChanges alternative={chosen} calculated={incident.calculated} activityName={activityName} />}
    </>
  )
}
