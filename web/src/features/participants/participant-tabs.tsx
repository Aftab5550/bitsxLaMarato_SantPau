import { useAudit } from '@/api/audit'
import type { Appointment, AuditEntry, ClinicalRecord, Participant, Study } from '@/api/contract'
import { useIncidents } from '@/api/incidents'
import { useSession } from '@/app/session'
import { EmptyState, QueryView } from '@/components/data-states'
import { DataTable, type Column } from '@/components/data-table'
import { StatusTag, type Tone } from '@/components/status-tag'
import { IncidentList } from '@/features/incidents/incident-row'
import { ca } from '@/i18n/ca'
import { formatDayMonth, formatDayTime, formatTime } from '@/lib/dates'
import { OpenDocument, TasksTable, VisitRegisterCell } from './documents-and-visits'
import { resultText } from './visit-rows'

const text = ca.participant
const visitName = (study: Study, id: string) => study.visits.find((visit) => visit.id === id)?.name ?? id
const activityName = (study: Study, id: string) => study.activities.find((item) => item.id === id)?.short_name ?? id

const RESULT_TONE: Record<Appointment['result']['status'], Tone> = {
  none: 'neutral', pending: 'pending', available: 'info', reviewed: 'confirmed',
}

/** Informes de les proves que ja s'han fet. */
export function ResultsTab({ participant, study }: { participant: Participant; study: Study }) {
  const { now } = useSession()
  const results = participant.appointments
    .filter((item) => item.status === 'done' && item.result.status !== 'none')
    .sort((a, b) => b.start.localeCompare(a.start))
  const columns: Column<Appointment>[] = [
    {
      id: 'activity',
      header: text.columns.activity,
      cell: ({ row }) => <span className="text-item">{activityName(study, row.original.activity_id)}</span>,
    },
    { id: 'visit', header: text.resultColumns.visit, cell: ({ row }) => visitName(study, row.original.visit_id) },
    {
      id: 'report',
      header: text.resultColumns.report,
      cell: ({ row: { original } }) => (
        <StatusTag tone={RESULT_TONE[original.result.status]}>{resultText(original, now)}</StatusTag>
      ),
    },
    {
      id: 'done',
      header: 'Estat',
      cell: ({ row: { original } }) => (
        <span className="flex flex-wrap items-center gap-2">
          <StatusTag tone="confirmed">Realitzada</StatusTag>
          <OpenDocument item={original} study={study} participant={participant} />
        </span>
      ),
    },
  ]
  return (
    <>
      {results.length === 0 ? (
        <EmptyState title={text.noResults} detail={text.noResultsDetail} />
      ) : (
        <DataTable label={text.tabs.results} columns={columns} data={results} getRowId={(item) => item.id} />
      )}
      <TasksTable participant={participant} study={study} />
    </>
  )
}

export function NoticesTab({ participantId }: { participantId: string }) {
  const incidents = useIncidents()
  const own = incidents.data?.filter((item) => item.affected_participants.includes(participantId)) ?? []
  return (
    <QueryView query={incidents} isEmpty={() => own.length === 0} empty={<EmptyState title={text.noNotices} />}>
      {() => <IncidentList incidents={own} />}
    </QueryView>
  )
}

const RECORD_TONE: Record<ClinicalRecord['status'], Tone> = {
  active: 'preventive', closed: 'neutral', current: 'info', recorded: 'confirmed',
}

export function RecordsTab({ participant, study }: { participant: Participant; study: Study }) {
  if (participant.clinical_records.length === 0) return <EmptyState title={text.noRecords} />
  const columns: Column<ClinicalRecord>[] = [
    { id: 'id', header: text.recordColumns.id, cell: ({ row }) => <span className="text-item">{row.original.id}</span> },
    { id: 'type', header: text.recordColumns.type, cell: ({ row }) => text.recordType[row.original.type] },
    { id: 'text', header: text.recordColumns.text, cell: ({ row }) => row.original.text },
    {
      id: 'visit',
      header: text.recordColumns.visit,
      cell: ({ row }) => <VisitRegisterCell record={row.original} participant={participant} study={study} />,
    },
    {
      id: 'status',
      header: text.recordColumns.status,
      cell: ({ row: { original } }) => (
        <StatusTag tone={RECORD_TONE[original.status]}>{text.recordStatus[original.status]}</StatusTag>
      ),
    },
  ]
  return (
    <DataTable
      label={text.tabs.records}
      columns={columns}
      data={participant.clinical_records}
      getRowId={(record) => record.id}
      columnClass={{ id: 'w-[9%]', type: 'w-[15%]', visit: 'w-[30%]', status: 'w-[12%]' }}
    />
  )
}

export function HistoryTab({ participantId }: { participantId: string }) {
  const { now } = useSession()
  const history = useAudit({ participantId })
  const columns: Column<AuditEntry>[] = [
    {
      id: 'at',
      header: text.historyColumns.at,
      cell: ({ row: { original: { at } } }) =>
        at.slice(0, 7) === now.slice(0, 7) ? formatDayTime(at) : `${formatDayMonth(at)}, ${formatTime(at)}`,
    },
    {
      id: 'actor',
      header: text.historyColumns.actor,
      cell: ({ row }) => <span className="text-item">{row.original.actor}</span>,
    },
    {
      id: 'what',
      header: text.historyColumns.what,
      cell: ({ row: { original } }) => (
        <div className="py-2">
          {original.title}
          <p className="text-small text-ink-soft">{original.detail}</p>
        </div>
      ),
    },
  ]
  return (
    <QueryView
      query={history}
      isEmpty={(list) => list.length === 0}
      empty={<EmptyState title={text.noHistory} />}
    >
      {(list) => (
        <DataTable
          label={text.tabs.history}
          columns={columns}
          data={list}
          getRowId={(entry) => entry.id}
          columnClass={{ at: 'w-[16%]', actor: 'w-[18%]' }}
        />
      )}
    </QueryView>
  )
}
