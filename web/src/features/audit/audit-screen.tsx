import { useSearchParams } from 'react-router'
import { useAudit } from '@/api/audit'
import type { AuditEntry } from '@/api/contract'
import { useParticipants } from '@/api/participants'
import { useStudies } from '@/api/studies'
import { useSession } from '@/app/session'
import { useStudyFilter } from '@/app/study-filter'
import { StudySelect } from '@/app/study-select'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { DataTable, type Column } from '@/components/data-table'
import { FilterSelect } from '@/components/filter-select'
import { Screen, ScreenTitle } from '@/components/screen'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayTime, formatTime, startOfWeek } from '@/lib/dates'
import { AccessTable } from './access-table'
import { affectsText } from './affects'
import { AuditDetail } from './audit-detail'
import { auditToCsv, downloadCsv } from './csv'
import { LoadTab } from './load-tab'

const text = ca.audit
const ALL = 'all'
const FILTER = 'h-8 text-small font-semibold'
const COLUMN_CLASS = { actor: 'w-42.5', affects: 'w-37.5' }
const PERIODS = [
  { value: 'today', label: text.filters.today },
  { value: 'week', label: text.filters.week },
  { value: ALL, label: text.filters.all },
]

/** Els filtres, la pestanya i la fila triada viuen a l'adreça: es poden recarregar i enllaçar. */
export function AuditScreen() {
  const { now } = useSession()
  const { studyId, setStudyId } = useStudyFilter()
  const [params, setParams] = useSearchParams()
  const tab = params.get('vista') ?? 'changes'
  const period = params.get('periode') ?? 'today'
  const participantId = params.get('participant') ?? undefined
  const actor = params.get('qui') ?? undefined

  const set = (key: string, value: string | undefined) =>
    setParams(
      (current) => {
        if (value === undefined) current.delete(key)
        else current.set(key, value)
        // Amb uns altres filtres, la fila triada pot no ser-hi.
        if (key !== 'entrada') current.delete('entrada')
        return current
      },
      { replace: true },
    )
  const clear = () => {
    setStudyId(undefined)
    setParams({ periode: ALL }, { replace: true })
  }

  const from = period === 'today' ? dayOf(now) : period === 'week' ? startOfWeek(now) : undefined
  const query = useAudit({ from, studyId, participantId, actor })
  // Sense filtres, per poder triar qualsevol persona que hi surti.
  const actors = [...new Set(useAudit().data?.map((entry) => entry.actor))].sort((a, b) => a.localeCompare(b, 'ca'))
  const participantIds = useParticipants().data?.map((item) => item.id) ?? []
  const studies = useStudies().data ?? []
  const names = new Map([
    ...participantIds.map((id) => [id, id] as const),
    ...studies.map((study) => [study.id, study.name] as const),
  ])
  const affects = (entry: AuditEntry) => affectsText(entry.affects, names)

  const entries = query.data ?? []
  const selected = entries.find((entry) => entry.id === params.get('entrada')) ?? entries[0]

  const columns: Column<AuditEntry>[] = [
    {
      id: 'at',
      header: text.columns.at,
      cell: ({ row: { original } }) => (
        <span className="block pl-2.5 text-ink-soft">
          {period === 'today' ? formatTime(original.at) : formatDayTime(original.at)}
        </span>
      ),
    },
    {
      id: 'actor',
      header: text.columns.actor,
      cell: ({ row }) => <span className="text-item">{row.original.actor}</span>,
    },
    {
      id: 'what',
      header: text.columns.what,
      cell: ({ row: { original } }) => (
        <div className="py-2">
          {/* La fila es pot clicar. El botó és la manera de triar-la amb el teclat. */}
          <button type="button" aria-pressed={original.id === selected?.id} className="rounded-block text-left">
            {original.title}
          </button>
          <p className="text-small text-ink-soft">{original.detail}</p>
        </div>
      ),
    },
    {
      id: 'affects',
      header: text.columns.affects,
      cell: ({ row }) => <span className="text-small">{affects(row.original)}</span>,
    },
  ]

  return (
    <Screen
      name={text.title}
      panelWidth={360}
      panelLabel={text.detailLabel}
      panel={tab === 'changes' && selected && <AuditDetail entry={selected} />}
    >
      <ScreenTitle
        className="mb-3"
        actions={
          tab === 'changes' && (
            <Button
              variant="secondary"
              disabled={entries.length === 0}
              onClick={() => downloadCsv(`registre-${dayOf(now)}.csv`, auditToCsv(entries, affects))}
            >
              {text.export}
            </Button>
          )
        }
      >
        {text.title}
      </ScreenTitle>
      <Tabs value={tab} onValueChange={(value) => set('vista', value === 'changes' ? undefined : value)}>
        <TabsList aria-label={text.title}>
          <TabsTrigger value="changes">{text.tabs.changes}</TabsTrigger>
          <TabsTrigger value="accesses">{text.tabs.accesses}</TabsTrigger>
          <TabsTrigger value="load">{text.tabs.load}</TabsTrigger>
        </TabsList>
        <TabsContent value="changes" className="pt-5">
          <div className="mb-3 flex flex-wrap gap-2">
            <FilterSelect
              label={text.filters.date}
              value={period}
              options={PERIODS}
              onChange={(value) => set('periode', value === 'today' ? undefined : value)}
              className={FILTER}
            />
            <StudySelect className={FILTER} />
            <FilterSelect
              label={text.filters.participant}
              value={participantId ?? ALL}
              options={[
                { value: ALL, label: text.filters.allParticipants },
                ...participantIds.map((id) => ({ value: id, label: id })),
              ]}
              onChange={(value) => set('participant', value === ALL ? undefined : value)}
              className={FILTER}
            />
            <FilterSelect
              label={text.filters.actor}
              value={actor ?? ALL}
              options={[{ value: ALL, label: text.filters.everyone }, ...actors.map((name) => ({ value: name, label: name }))]}
              onChange={(value) => set('qui', value === ALL ? undefined : value)}
              className={FILTER}
            />
          </div>
          <QueryView
            query={query}
            loading={<LoadingState rows={8} />}
            isEmpty={(list) => list.length === 0}
            empty={
              <EmptyState
                title={text.empty}
                action={
                  <Button variant="secondary" onClick={clear}>
                    {text.clear}
                  </Button>
                }
              />
            }
          >
            {(list) => (
              <DataTable
                label={text.tabs.changes}
                columns={columns}
                data={list}
                getRowId={(entry) => entry.id}
                columnClass={{ ...COLUMN_CLASS, at: period === 'today' ? 'w-15 pl-2.5' : 'w-30 pl-2.5' }}
                rowProps={(entry) => ({
                  'aria-selected': entry.id === selected?.id,
                  onClick: () => set('entrada', entry.id),
                  className: 'cursor-pointer',
                })}
              />
            )}
          </QueryView>
          <p className="mt-5 text-small text-ink-soft">{text.footer}</p>
        </TabsContent>
        <TabsContent value="accesses" className="pt-5">
          <AccessTable />
        </TabsContent>
        <TabsContent value="load" className="pt-5">
          <LoadTab />
        </TabsContent>
      </Tabs>
    </Screen>
  )
}
