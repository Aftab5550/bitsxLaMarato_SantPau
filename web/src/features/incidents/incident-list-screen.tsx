import { useIncidents } from '@/api/incidents'
import { EmptyState, QueryView } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { ca } from '@/i18n/ca'
import { IncidentHistory } from './incident-history'
import { IncidentList } from './incident-row'

export function IncidentListScreen() {
  const incidents = useIncidents()
  return (
    <Screen name={ca.incidents.title}>
      <ScreenTitle detail={ca.incidents.detail}>{ca.incidents.title}</ScreenTitle>
      <QueryView
        query={incidents}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title={ca.control.noIncidents} />}
      >
        {(list) => <IncidentList incidents={list} />}
      </QueryView>
      <IncidentHistory open={incidents.data ?? []} />
    </Screen>
  )
}
