import { patientLabel } from '@/lib/patients'
import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import type { Appointment, Resource } from '@/api/contract'
import { useIncidents } from '@/api/incidents'
import { useParticipant } from '@/api/participants'
import { useStudy } from '@/api/studies'
import { useCan } from '@/app/session'
import { DetailList } from '@/components/detail-list'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import {
  dayOf, daysBetween, formatDayMonth, formatDayShort, formatDayTime, formatTime, formatTimeRange, formatWeekday,
} from '@/lib/dates'
import { formatList, lowerFirst } from '@/lib/text'
import { MoveDialog } from './move-dialog'
import { appointmentState, appointmentTone, TONE_TAG, type AgendaNames } from './rows'

const text = ca.agenda.panel
/** Dc. 3 de febrer */
const shortDate = (iso: string) => `${formatWeekday(iso)} ${formatDayMonth(iso)}`
const shortDateTime = (iso: string) => `${shortDate(iso)}, ${formatTime(iso)}`

interface AppointmentPanelProps {
  item: Appointment
  resources: readonly Resource[]
  agendaVersion: number
  names: AgendaNames
  moved: boolean
  /** S'ha obert des de la graella: el focus ve al panell. */
  takesFocus: boolean
  onMoved: (start: string) => void
  onClose: () => void
}

export function AppointmentPanel({
  item, resources, agendaVersion, names, moved, takesFocus, onMoved, onClose,
}: AppointmentPanelProps) {
  const can = useCan()
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (takesFocus) root.current?.focus()
  }, [takesFocus])
  const incidents = useIncidents({ enabled: can('view:incidents') })
  // Una cita moguda a mà pot seguir a la llista de l'imprevist, però ja no té res per resoldre.
  const incident = incidents.data?.find(({ id, affected_appointments }) =>
    item.conflict ? id === item.conflict.incident_id : item.change_requested && affected_appointments.includes(item.id),
  )
  const activity = lowerFirst(names.activity(item.study_id, item.activity_id))
  const own = resources.filter((resource) => item.resource_ids.includes(resource.id))
  const people = own.filter((resource) => resource.kind !== 'space')
  const places = own.filter((resource) => resource.kind === 'space')
  const { result } = item
  const movable = can('appointment:move') && ['proposed', 'scheduled', 'confirmed'].includes(item.status)

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="outline-none"
      onKeyDown={(event) => {
        // El diàleg de moure la cita és a fora del panell i té el seu propi Escape.
        if (event.key === 'Escape' && event.currentTarget.contains(event.target as Node)) onClose()
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <StatusTag tone={TONE_TAG[appointmentTone(item)]}>{appointmentState(item)}</StatusTag>
        <button
          type="button"
          aria-label={text.close}
          onClick={onClose}
          className="-mr-2 grid size-8 place-items-center rounded-control text-ink-soft hover:bg-unavailable"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <h2 className="text-section">{`${patientLabel(item.participant_id)}, ${activity}`}</h2>
      <p role="status" className="text-small font-semibold text-brand-strong">
        {moved && text.moved}
      </p>
      {item.conflict && (
        <p className="mt-2 text-ink-soft">
          {item.conflict.message} {text.rule(item.conflict.rule)}
        </p>
      )}
      {item.change_requested && <p className="mt-2 text-ink-soft">{text.requested}</p>}
      <div className="mt-4">
        <DetailList
          items={[
            { label: text.scheduled, value: text.when(shortDate(item.start), formatTimeRange(item.start, item.end)) },
            { label: 'Tipus', value: item.modality === 'telefonica' ? 'Telefònica' : 'Presencial' },
            {
              label: text.validated,
              value: item.validated
                ? text.validatedBy(item.validated.by, lowerFirst(shortDateTime(item.validated.at)))
                : text.notValidated,
            },
            ...(item.participant_confirmed
              ? [
                  {
                    label: text.participantConfirmed,
                    value: text.validatedBy(
                      item.participant_confirmed.by,
                      lowerFirst(shortDateTime(item.participant_confirmed.at)),
                    ),
                  },
                ]
              : []),
            { label: text.with, value: formatList(people.map((resource) => resource.name)) },
            { label: text.where, value: formatList(places.map(({ name, building }) => text.place(name, building))) },
            ...(result.status === 'pending' && result.expected_at
              ? [{ label: text.report, value: shortDateTime(result.expected_at) }]
              : []),
            ...(result.status === 'available' ? [{ label: text.report, value: text.reportReady }] : []),
            ...(result.status === 'reviewed' ? [{ label: text.report, value: text.reportReviewed }] : []),
            ...(item.needed_by
              ? [
                  {
                    label: text.neededBy,
                    value: `${names.activity(item.study_id, item.needed_by.activity_id)}, ${lowerFirst(shortDateTime(item.needed_by.start))}`,
                  },
                ]
              : []),
          ].filter((entry) => entry.value !== '')}
        />
      </div>
      <VisitWindow item={item} />
      <div className="mt-6 flex flex-col gap-2 short:mt-4">
        {incident && (
          <Button asChild variant={can('incident:decide') ? 'primary' : 'secondary'}>
            <Link to={`/imprevistos/${incident.id}`}>
              {can('incident:decide') ? ca.incidents.action[incident.action] : ca.audit.openIncident}
            </Link>
          </Button>
        )}
        {movable && (
          <MoveDialog
            item={item}
            title={ca.move.title(item.participant_id, activity)}
            current={`${formatDayTime(item.start)}, ${formatList(own.map((resource) => resource.name))}`}
            resources={resources}
            agendaVersion={agendaVersion}
            onMoved={onMoved}
          />
        )}
      </div>
    </div>
  )
}

/** Finestra de la visita, que ve de la fitxa. Sense D0 encara no existeix. */
function VisitWindow({ item }: { item: Appointment }) {
  const participant = useParticipant(item.participant_id)
  const study = useStudy(item.study_id)
  const visit = study.data?.visits.find((candidate) => candidate.id === item.visit_id)
  if (!participant.data || !visit) return null
  const window = participant.data.visits.find((candidate) => candidate.visit_id === item.visit_id)?.window
  const day = dayOf(item.start)
  const position = window
    ? Math.min(100, Math.max(0, (daysBetween(window.from, day) / Math.max(1, daysBetween(window.from, window.to))) * 100))
    : 0
  return (
    <section className="mt-5">
      <h3 className="text-small text-ink-soft">{text.window(ca.cause.visit(visit.name))}</h3>
      {window ? (
        <>
          <p className="sr-only">
            {text.windowDetail(formatDayMonth(window.from), formatDayMonth(window.to), formatDayMonth(day))}
          </p>
          <div aria-hidden>
            <div className="relative my-3 h-2 rounded-block bg-brand" title={formatDayShort(day)}>
              <span
                className={`absolute -top-1.5 h-5 w-1 -translate-x-1/2 rounded-block ${item.conflict ? 'bg-critical' : 'bg-ink'}`}
                style={{ left: `${position}%` }}
              />
            </div>
            <p className="flex justify-between text-small">
              <span>{formatDayMonth(window.from)}</span>
              <span>{formatDayMonth(window.to)}</span>
            </p>
          </div>
        </>
      ) : (
        <p className="text-item">{text.noWindow}</p>
      )}
    </section>
  )
}
