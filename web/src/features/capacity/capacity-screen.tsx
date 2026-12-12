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
import { DaySchedule } from './day-schedule'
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
  const { title, detail } = capacitySummary(resources, risks, now, activityName)
  return (
    <Screen name={ca.nav.capacity}>
      <ScreenTitle detail={detail}>{title}</ScreenTitle>
      {resources.length === 0 ? (
        <EmptyState title={text.empty} />
      ) : (
        <>
          <CapacityRadar resources={resources} activityName={activityName} />
          <DaySchedule resources={resources} activityName={activityName} />
        </>
      )}
      <div className="mt-6 grid grid-cols-[400px_minmax(0,1fr)] gap-12">
        <Risks risks={risks} resources={resources} />
        <section>
          <h2 className="mb-1 text-section">{text.sections}</h2>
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
      </div>
    </Screen>
  )
}
