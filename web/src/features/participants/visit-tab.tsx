import type { Participant, Study } from '@/api/contract'
import { useSession } from '@/app/session'
import { AppointmentStatus } from '@/components/appointment-status'
import { EmptyState } from '@/components/data-states'
import { DataTable, type Column } from '@/components/data-table'
import { FilterSelect } from '@/components/filter-select'
import { StatusTag } from '@/components/status-tag'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayRange, formatTime } from '@/lib/dates'
import { lowerFirst, upperFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { resultText, visitRows, when, type VisitRow } from './visit-rows'

const text = ca.participant
const COLUMN_CLASS = { activity: 'w-[21%]', scheduled: 'w-[20%]', validated: 'w-[23%]', result: 'w-[22%]' }

interface VisitTabProps {
  participant: Participant
  study: Study
  visitId: string
  onVisit: (visitId: string) => void
}

export function VisitTab({ participant, study, visitId, onVisit }: VisitTabProps) {
  const { now } = useSession()
  const visits = [...study.visits].sort((a, b) => a.order - b.order)
  const visit = visits.find((item) => item.id === visitId) ?? visits[0]
  if (!visit) return <EmptyState title={text.noVisitActivities} />

  const title = (name: string) => upperFirst(ca.cause.visit(name))
  const window = participant.visits.find((item) => item.visit_id === visit.id)?.window
  const rows = visitRows(participant, study, visit.id)
  const done = rows.filter((row) => row.appointment?.status === 'done').length

  const validated = ({ appointment, waits }: VisitRow) => {
    // Abans de fer la prova, `validated` és qui en va confirmar la cita.
    if (appointment?.status === 'done' && appointment.validated) {
      const { by, at } = appointment.validated
      return text.by(by, dayOf(at) === dayOf(now) ? text.today(formatTime(at)) : lowerFirst(when(at, now)))
    }
    return waits > 0 ? text.waits(waits) : text.pending
  }

  const columns: Column<VisitRow>[] = [
    {
      id: 'activity',
      header: text.columns.activity,
      cell: ({ row }) => <span className="text-item">{row.original.activity.short_name}</span>,
    },
    {
      id: 'scheduled',
      header: text.columns.scheduled,
      cell: ({ row: { original: { appointment } } }) =>
        appointment ? when(appointment.start, now) : <span className="text-ink-soft">{text.notScheduled}</span>,
    },
    {
      id: 'validated',
      header: text.columns.validated,
      cell: ({ row: { original } }) => {
        const value = validated(original)
        return <span className={cn(value === text.pending && 'text-ink-soft')}>{value}</span>
      },
    },
    {
      id: 'result',
      header: text.columns.result,
      cell: ({ row: { original: { appointment } } }) => (
        <span className="text-ink-soft">{appointment ? resultText(appointment, now) : text.pending}</span>
      ),
    },
    {
      id: 'status',
      header: text.columns.status,
      cell: ({ row: { original: { appointment } } }) =>
        appointment ? <AppointmentStatus appointment={appointment} /> : <StatusTag tone="neutral">{text.toSchedule}</StatusTag>,
    },
  ]

  return (
    <>
      <div className="mb-1 flex items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <h2 className="text-section">{title(visit.name)}</h2>
          <FilterSelect
            label={text.visitLabel}
            value={visit.id}
            options={visits.map((item) => ({ value: item.id, label: item.name }))}
            onChange={onVisit}
            className="h-8 text-small font-semibold"
          />
        </div>
        <p className="text-small text-ink-soft">
          {text.visitSummary(done, rows.length, window ? formatDayRange(window.from, window.to) : null)}
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={text.noVisitActivities} />
      ) : (
        <div className="[&_td]:h-9.25">
          <DataTable
            label={title(visit.name)}
            columns={columns}
            data={rows}
            getRowId={(row) => row.activity.id}
            columnClass={COLUMN_CLASS}
          />
        </div>
      )}
    </>
  )
}
