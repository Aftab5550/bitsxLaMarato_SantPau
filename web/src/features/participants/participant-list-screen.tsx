import { useSearchParams } from 'react-router'
import type { ParticipantSummary } from '@/api/contract'
import { useParticipants } from '@/api/participants'
import { useStudyFilter } from '@/app/study-filter'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { FilterSelect } from '@/components/filter-select'
import { Screen, ScreenTitle } from '@/components/screen'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { ParticipantsTable } from './participants-table'

const text = ca.participantList
const ALL = 'all'
const FILTER = 'h-8 text-small font-semibold'
const PHASES = [
  { value: ALL, label: text.filters.allPhases },
  ...Object.entries(text.phase).map(([value, label]) => ({ value, label })),
]
const SITUATIONS = [
  { value: ALL, label: text.filters.allSituations },
  ...Object.entries(ca.participants.situation).map(([value, label]) => ({ value, label })),
]

/** L'estudi es filtra a la capçalera. La fase i la situació viuen a l'adreça. */
export function ParticipantListScreen() {
  const { studyId, setStudyId } = useStudyFilter()
  const participants = useParticipants({ studyId })
  const [params, setParams] = useSearchParams()
  const phase = params.get('fase') ?? ALL
  const situation = params.get('situacio') ?? ALL
  const set = (key: string, value: string) =>
    setParams(
      (current) => {
        if (value === ALL) current.delete(key)
        else current.set(key, value)
        return current
      },
      { replace: true },
    )
  const matches = (item: ParticipantSummary) =>
    (phase === ALL || item.phase === phase) && (situation === ALL || item.situation === situation)
  const clear = () => {
    setStudyId(undefined)
    setParams({}, { replace: true })
  }

  return (
    <Screen name={ca.nav.participants}>
      <ScreenTitle className="mb-3">{ca.nav.participants}</ScreenTitle>
      <div className="mb-3 flex items-center gap-2">
        <FilterSelect
          label={text.filters.phase}
          value={phase}
          options={PHASES}
          onChange={(value) => set('fase', value)}
          className={FILTER}
        />
        <FilterSelect
          label={text.filters.situation}
          value={situation}
          options={SITUATIONS}
          onChange={(value) => set('situacio', value)}
          className={FILTER}
        />
        {participants.data && (
          <p role="status" className="ml-auto text-small text-ink-soft">
            {text.summary(participants.data.filter(matches).length, participants.data.length)}
          </p>
        )}
      </div>
      <QueryView
        query={participants}
        loading={<LoadingState rows={8} />}
        isEmpty={(list) => !list.some(matches)}
        empty={
          <EmptyState
            title={participants.data?.length === 0 ? ca.control.noParticipants : text.empty}
            action={
              <Button variant="secondary" onClick={clear}>
                {text.clear}
              </Button>
            }
          />
        }
      >
        {(list) => <ParticipantsTable participants={list.filter(matches)} />}
      </QueryView>
    </Screen>
  )
}
