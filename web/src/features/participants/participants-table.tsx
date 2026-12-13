import { useMemo } from 'react'
import { Link } from 'react-router'
import type { ParticipantSummary } from '@/api/contract'
import { useReviewParticipant } from '@/api/participants'
import { useActivityNames, useStudyNames } from '@/api/studies'
import { useCan, useSession } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { DataTable, type Column } from '@/components/data-table'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Checkbox } from '@/components/ui/checkbox'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayTime, formatTime } from '@/lib/dates'
import { patientName } from '@/lib/patients'
import { lowerFirst } from '@/lib/text'
import { cn } from '@/lib/utils'

const text = ca.participants
const SITUATION_TONE: Record<ParticipantSummary['situation'], Tone> = {
  affected: 'critical',
  change_requested: 'pending',
  ok: 'info',
}
const SITUATION_ORDER: ParticipantSummary['situation'][] = ['affected', 'change_requested', 'ok']

// Proporcions i no píxels: la taula ha de cabre també a 1280.
const COLUMN_CLASS = {
  code: 'w-[17%]', progress: 'w-[21%]', study: 'w-[12%]', next: 'w-[22%]', situation: 'w-[17%]', reviewed: 'w-[11%]',
}

/** Noms curts de les fases, en el mateix ordre que les caselles. */
const PHASES = ['Selecció', 'Basal', 'Setm. 4', 'Setm. 8', 'Setm. 12', 'Setm. 16', 'Setm. 20', 'Setm. 24']

function ProgressHeader() {
  return (
    <span className="block">
      <span className="block">{text.columns.progress}</span>
      <span className="mt-1 flex h-8 w-full max-w-56 gap-[3px] text-[10px] leading-none font-normal text-ink-soft">
        {PHASES.map((phase) => (
          <span key={phase} className="relative flex-1">
            <span className="absolute bottom-0 left-1/2 origin-bottom-left -rotate-[38deg] whitespace-nowrap">{phase}</span>
          </span>
        ))}
      </span>
    </span>
  )
}

/** Una casella per visita: les tancades i l'actual, plenes. */
function Progress({ progress }: { progress: ParticipantSummary['progress'] }) {
  const { closed, total, current } = progress
  return (
    <span role="img" aria-label={text.progress(closed, total, current)} className="flex w-full max-w-56 items-center gap-[3px]">
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          title={PHASES[index]}
          className={cn('h-2 flex-1 rounded-[2px]', index < closed ? 'bg-brand' : index === closed ? 'bg-brand-action ring-2 ring-brand/30' : 'bg-line')}
        />
      ))}
    </span>
  )
}

function Reviewed({ participant }: { participant: ParticipantSummary }) {
  const { now } = useSession()
  const can = useCan()
  const review = useReviewParticipant()
  const { id, reviewed } = participant
  // La casella és diària: una revisió d'un altre dia no compta per avui.
  const today = reviewed && dayOf(reviewed.at) === dayOf(now) ? reviewed : null
  return (
    <span className="flex items-center gap-1.5">
      <Checkbox
        checked={today !== null || review.isPending}
        disabled={today !== null || review.isPending || !can('participant:review')}
        onCheckedChange={() => review.mutate(id)}
        aria-label={today ? text.reviewedBy(id, today.by, formatTime(today.at)) : text.markReviewed(id)}
        title={today ? text.reviewedBy(id, today.by, formatTime(today.at)) : undefined}
      />
      {today && <span className="text-small text-ink-soft">{formatTime(today.at)}</span>}
      <ActionError error={review.error} />
    </span>
  )
}

export function ParticipantsTable({ participants }: { participants: ParticipantSummary[] }) {
  const activityName = useActivityNames()
  const studyName = useStudyNames()

  // Primer qui té un problema. Dins de cada grup es manté l'ordre de l'API.
  const rows = useMemo(
    () =>
      [...participants].sort(
        (a, b) => SITUATION_ORDER.indexOf(a.situation) - SITUATION_ORDER.indexOf(b.situation),
      ),
    [participants],
  )
  const columns: Column<ParticipantSummary>[] = [
    {
      id: 'code',
      header: text.columns.code,
      cell: ({ row }) => (
        <Link to={`/participants/${row.original.id}`} className="rounded-block text-item hover:text-brand-action">
          <span className="font-semibold">{row.original.id}</span>
          {patientName(row.original.id) && (
            <span className="ml-1.5 text-ink-soft">{patientName(row.original.id)}</span>
          )}
        </Link>
      ),
    },
    { id: 'progress', header: () => <ProgressHeader />, cell: ({ row }) => <Progress progress={row.original.progress} /> },
    {
      id: 'study',
      header: text.columns.study,
      cell: ({ row }) => <span className="text-small whitespace-nowrap">{studyName(row.original.study_id)}</span>,
    },
    {
      id: 'next',
      header: text.columns.next,
      cell: ({ row: { original } }) => {
        const next = original.next_appointment
        return (
          <span className={cn('text-small', !next && 'text-ink-soft')}>
            {next
              ? `${formatDayTime(next.start)}, ${lowerFirst(activityName(original.study_id, next.activity_id))}`
              : text.noNext}
          </span>
        )
      },
    },
    {
      id: 'situation',
      header: text.columns.situation,
      cell: ({ row: { original } }) => (
        <StatusTag tone={SITUATION_TONE[original.situation]}>{text.situation[original.situation]}</StatusTag>
      ),
    },
    { id: 'reviewed', header: text.columns.reviewed, cell: ({ row }) => <Reviewed participant={row.original} /> },
  ]
  return (
    <DataTable
      label={ca.control.participants}
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      columnClass={COLUMN_CLASS}
    />
  )
}
