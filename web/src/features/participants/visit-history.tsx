import type { Participant, Study } from '@/api/contract'
import { StatusTag, type Tone } from '@/components/status-tag'
import { formatDayMonthShort, formatDayRange } from '@/lib/dates'
import { useStore } from '@/lib/demo-store'
import { cn } from '@/lib/utils'
import { manualDone, manualKey, registrations } from './documents-and-visits'
import { visitRows } from './visit-rows'
import { DataTable } from '@/components/data-table'
import { COLUMN_CLASS, useVisitColumns, type HistoryRow } from './visit-tab'

type Status = Participant['visits'][number]['status'] | 'registered'

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  completed: { label: 'Completada', tone: 'confirmed' },
  registered: { label: 'Registrada', tone: 'confirmed' },
  in_progress: { label: 'En curs', tone: 'info' },
  scheduled: { label: 'Programada', tone: 'info' },
  partial: { label: 'Programada en part', tone: 'pending' },
  pending: { label: 'Per programar', tone: 'neutral' },
}

/** Totes les visites del pacient: les fetes, la d'ara i les que vindran. */
export function VisitHistory({
  participant, study, selected, onSelect,
}: { participant: Participant; study: Study; selected: string; onSelect: (id: string) => void }) {
  const manual = useStore(manualDone)
  const saved = useStore(registrations)
  const visits = [...study.visits].sort((a, b) => a.order - b.order)
  const base = useVisitColumns(participant, study)
  const columns = [
    {
      id: 'visit',
      header: 'Visita',
      cell: ({ row }: { row: { original: HistoryRow } }) => (
        <button type="button" className="text-left font-semibold hover:underline" onClick={() => onSelect(row.original.visitId)}>
          {row.original.visitName}
        </button>
      ),
    },
    ...base,
  ] as typeof base
  const all: HistoryRow[] = visits.flatMap((visit) =>
    visitRows(participant, study, visit.id).map((row) => ({ ...row, visitId: visit.id, visitName: visit.name })),
  )
  return (
    <section aria-labelledby="historial-visites" className="mt-5">
      <h2 id="historial-visites" className="mb-2 text-section">
        Historial de visites
      </h2>
      <ol className="flex gap-2 overflow-x-auto pb-1">
        {visits.map((visit) => {
          const info = participant.visits.find((item) => item.visit_id === visit.id)
          const rows = visitRows(participant, study, visit.id)
          const done = rows.filter(
            (row) => row.appointment?.status === 'done' || manual[manualKey(participant.id, visit.id, row.activity.id)],
          ).length
          const dates = rows.flatMap((row) => (row.appointment ? [row.appointment.start] : [])).sort()
          const registered = saved[`${participant.id}:visita:${visit.id}`]?.complete
          const status = STATUS[registered ? 'registered' : (info?.status ?? 'pending')]
          const active = visit.id === selected
          return (
            <li key={visit.id} className="min-w-36 flex-1">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(visit.id)}
                className={cn(
                  'flex h-full w-full flex-col items-start gap-1 rounded-panel border px-3 py-2 text-left hover:border-brand',
                  active ? 'border-brand bg-brand-soft shadow-[inset_0_-3px_0_var(--color-brand)]' : 'border-line bg-surface',
                )}
              >
                <span className="text-item font-semibold">{visit.name}</span>
                <span className="text-small text-ink-soft">
                  {dates.length > 0
                    ? dates[0]!.slice(0, 10) === dates.at(-1)!.slice(0, 10)
                      ? formatDayMonthShort(dates[0]!)
                      : `${formatDayMonthShort(dates[0]!)} – ${formatDayMonthShort(dates.at(-1)!)}`
                    : info?.window
                      ? formatDayRange(info.window.from, info.window.to)
                      : 'Sense dates'}
                </span>
                <span className="text-small">
                  {done} de {rows.length} proves
                </span>
                <StatusTag tone={status.tone}>{status.label}</StatusTag>
              </button>
            </li>
          )
        })}
      </ol>
      <div className="mt-3 min-w-0 overflow-x-auto [&_table]:min-w-[1216px] [&_td]:h-9.25">
        <DataTable
          label="Historial de visites"
          columns={columns}
          data={all}
          getRowId={(row) => `${row.visitId}:${row.activity.id}`}
          columnClass={COLUMN_CLASS}
          rowProps={(row) => (row.visitId === selected ? { className: 'bg-brand-soft/50' } : {})}
        />
      </div>
    </section>
  )
}
