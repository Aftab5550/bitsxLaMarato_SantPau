import { useState } from 'react'
import { Link } from 'react-router'
import { useCapacity, useSections } from '@/api/capacity'
import type { CapacityResponse } from '@/api/contract'
import { useActivityNames, useStudies } from '@/api/studies'
import { useSession } from '@/app/session'
import { EmptyState, ErrorState, LoadingState, QueryView } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { ca } from '@/i18n/ca'
import { dayOf } from '@/lib/dates'
import type { ClosedSlot } from './block-dialog'
import { CapacityRadar } from './capacity-radar'
import { DayAvailability } from './day-availability'
import { DaySchedule } from './day-schedule'
import { EquipmentGroups } from './equipment-groups'
import { Risks } from './risks'
import { SectionsTable } from './sections-table'
import { capacitySummary } from './summary'

const text = ca.capacity
const WEEKS = 8

/** La capacitat no diu de quin estudi és cada prova. Avui només n'hi ha un d'actiu. */
function useActiveActivityName() {
  const studyId = useStudies().data?.find((study) => study.status === 'active')?.id
  const nameOf = useActivityNames()
  return (activityId: string) => (studyId ? nameOf(studyId, activityId) : activityId)
}

export function CapacityScreen() {
  const { now } = useSession()
  const capacity = useCapacity({ from: dayOf(now), weeks: WEEKS })
  if (capacity.data) return <LoadedCapacity capacity={capacity.data} />
  return (
    <Screen name={ca.nav.capacity}>
      <ScreenTitle>{ca.nav.capacity}</ScreenTitle>
      {capacity.isError ? (
        <ErrorState error={capacity.error} onRetry={() => void capacity.refetch()} />
      ) : (
        <LoadingState rows={6} />
      )}
    </Screen>
  )
}

function LoadedCapacity({ capacity: { resources, risks } }: { capacity: CapacityResponse }) {
  const { now } = useSession()
  const activityName = useActiveActivityName()
  const sections = useSections()
  const [closed, setClosed] = useState<ClosedSlot>()
  const { detail } = capacitySummary(resources, risks, now, activityName)
  return (
    <Screen name={ca.nav.capacity}>
      <ScreenTitle detail={detail}>Disponibilitat equips i sales</ScreenTitle>
      {resources.length === 0 ? (
        <EmptyState title={text.empty} />
      ) : (
        <>
          <DayAvailability />
          <EquipmentGroups />
          <CapacityRadar resources={resources} activityName={activityName} />
          {risks.length > 0 && <div className="mt-6"><Risks risks={risks} resources={resources} /></div>}
          <DaySchedule resources={resources} activityName={activityName} />
        </>
      )}
      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-section">{text.sections}</h2>
        <p className="mb-3 text-small text-ink-soft">
          Cada secció diu si té al dia el calendari del mes vinent. Si està pendent, podeu enviar-li un recordatori.
        </p>
        <div role="status">
          {closed && (
            <p className="my-2 rounded-control bg-brand-soft px-3.5 py-2.5 text-item text-brand-strong">
              {closed.message}{' '}
              {closed.incidentId && (
                <Link to={`/imprevistos/${closed.incidentId}`} className="rounded-block underline">
                  {ca.block.openIncident}
                </Link>
              )}
            </p>
          )}
        </div>
        <QueryView query={sections} loading={<LoadingState rows={5} />}>
          {(list) => <SectionsTable sections={list} onClosed={setClosed} />}
        </QueryView>
      </section>
    </Screen>
  )
}
