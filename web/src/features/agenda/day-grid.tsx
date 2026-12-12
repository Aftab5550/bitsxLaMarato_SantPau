import { patientLabel } from '@/lib/patients'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { AgendaResponse, Appointment, ISODate } from '@/api/contract'
import { AppointmentBlock } from '@/components/appointment-block'
import { ca } from '@/i18n/ca'
import { addMinutes, dayOf, formatTime, formatTimeRange, minutesBetween } from '@/lib/dates'
import { lowerFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { assignLanes, availableRanges, axisRange, dayAxis, freeRanges, gaps, hoursOf, labelSpot, position, type Range } from './layout'
import type { NewAppointmentStart } from './new-appointment-dialog'
import { appointmentTone, describeAppointment, spaceConflicts, type AgendaNames, type AgendaRow, type Grouping } from './rows'

const text = ca.agenda
// --lane: alçada d'una línia de cites. --block-top: espai que hi queda a sobre de cada cita.
const LANES = '[--lane:54px] [--block-top:5px] short:[--lane:42px] short:[--block-top:3px]'
const BLOCK_HEIGHT = 'h-11 short:h-9'
const laneTop = (lane: number) => `calc(var(--lane) * ${lane} + var(--block-top))`
const NAME = 'sticky left-0 z-20 w-35.5 shrink-0 border-r border-line bg-surface'

interface DayGridProps {
  day: ISODate
  agenda: AgendaResponse
  grouping: Grouping
  rows: readonly AgendaRow[]
  spaces: readonly AgendaRow[]
  names: AgendaNames
  selectedId: string | undefined
  onSelect: (id: string) => void
  focus?: string
  onDropAppointment?: (id: string, day: ISODate, resourceId: string | undefined, time?: string) => void
  /** Ratolí sobre una visita (o fora, amb undefined). */
  onHoverPatient?: (id: string | undefined) => void
  /** Amb un pacient triat, els espais es despleguen per veure'n les reserves. */
  openSpaces?: boolean
  now?: string
  /** Clic en un espai lliure: cita nova. */
  onAddAppointment?: (start: NewAppointmentStart) => void
}

export function DayGrid({
  day, agenda, grouping, rows, spaces, names, selectedId, onSelect, focus, onDropAppointment, onHoverPatient, openSpaces,
  now, onAddAppointment,
}: DayGridProps) {
  const [toggled, setOpen] = useState<boolean>()
  const open = toggled ?? Boolean(openSpaces)
  const onDay = (row: AgendaRow): AgendaRow => ({
    ...row,
    appointments: row.appointments.filter((item) => dayOf(item.start) === day),
  })
  const dayRows = rows.map(onDay)
  const daySpaces = spaces.map(onDay)
  const axis = dayAxis(dayRows.flatMap((row) => row.appointments))
  const frame = axisRange(day, axis)
  const hours = hoursOf(axis)
  const row = (item: AgendaRow) => (
    <Row
      key={item.id}
      row={item}
      frame={frame}
      hours={hours.length}
      agenda={agenda}
      grouping={grouping}
      names={names}
      selectedId={selectedId}
      onSelect={onSelect}
      focus={focus}
      onDropAppointment={onDropAppointment}
      onHoverPatient={onHoverPatient}
      now={now}
      onAddAppointment={onAddAppointment}
    />
  )
  return (
    <div className={cn(LANES, 'relative min-h-60 overflow-auto rounded-panel border border-line')}>
      {/* Si la pantalla és estreta, la graella es desplaça i la columna de noms es queda. */}
      <div style={{ minWidth: 142 + hours.length * 90 }}>
        <div aria-hidden className="sticky top-0 z-30 flex h-7.5 border-b border-line bg-surface text-small text-ink-soft">
          <div className={NAME} />
          {hours.map((hour) => (
            <span key={hour} className="flex-1 pt-1.5 pl-1.5">{`${hour}.00`}</span>
          ))}
        </div>
        <ul>{dayRows.map(row)}</ul>
        {daySpaces.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="sticky left-0 flex h-9.5 items-center gap-2 px-3.5 text-item"
            >
              <ChevronRight className={cn('size-4 text-ink-soft', open && 'rotate-90')} aria-hidden />
              {text.spaces(daySpaces.length, spaceConflicts(daySpaces, agenda))}
            </button>
            {open && <ul className="border-t border-line">{daySpaces.map(row)}</ul>}
          </>
        )}
      </div>
    </div>
  )
}

interface RowProps extends Pick<DayGridProps, 'agenda' | 'grouping' | 'names' | 'selectedId' | 'onSelect' | 'focus' | 'onDropAppointment' | 'onHoverPatient' | 'now' | 'onAddAppointment'> {
  row: AgendaRow
  frame: Range
  hours: number
}

function Row({ row, frame, hours, agenda, grouping, names, selectedId, onSelect, focus, onDropAppointment, onHoverPatient, now, onAddAppointment }: RowProps) {
  const { lanes, laneOf } = assignLanes(row.appointments)
  // La fila té una reserva del pacient destacat: el nom també es destaca.
  const reserved = focus !== undefined && row.appointments.some((item) => item.participant_id === focus)
  return (
    <li className="flex border-b border-line last:border-b-0">
      <div className={cn(NAME, 'py-2 pr-1 pl-3.5 short:py-0.5', reserved && 'bg-brand-soft shadow-[inset_4px_0_0_var(--color-brand)]')}>
        <h2 className={cn('truncate text-item', reserved && 'font-semibold text-brand-strong')} title={row.name}>
          {row.name}
        </h2>
        {row.detail && <p className="text-small text-ink-soft">{row.detail}</p>}
      </div>
      <div
        className="relative min-w-0 flex-1"
        style={{ height: `calc(var(--lane) * ${lanes})` }}
        onDragOver={(event) => {
          if (onDropAppointment && event.dataTransfer.types.includes('text/x-cita')) {
            event.preventDefault()
            event.currentTarget.classList.add('bg-brand-soft')
          }
        }}
        onDragLeave={(event) => event.currentTarget.classList.remove('bg-brand-soft')}
        onDrop={(event) => {
          event.currentTarget.classList.remove('bg-brand-soft')
          const id = event.dataTransfer.getData('text/x-cita')
          if (!id || !onDropAppointment) return
          event.preventDefault()
          // L'hora surt de la posició on s'ha deixat anar, arrodonida a 5 minuts.
          const box = event.currentTarget.getBoundingClientRect()
          const fraction = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1)
          const minutes = Math.round((fraction * minutesBetween(frame.start, frame.end)) / 5) * 5
          onDropAppointment(id, dayOf(frame.start), row.resource?.id, addMinutes(frame.start, minutes).slice(11))
        }}
      >
        {row.resource && <Availability row={row} frame={frame} agenda={agenda} />}
        <div aria-hidden className="absolute inset-0 flex">
          {Array.from({ length: hours }, (_, index) => (
            <span key={index} className="flex-1 border-l border-line first:border-l-0" />
          ))}
        </div>
        {row.resource &&
          row.appointments.map((item) => (
            <Margin
              key={item.id}
              item={item}
              minutes={agenda.margin_after_min}
              frame={frame}
              lane={laneOf.get(item.id) ?? 0}
              state={focus === undefined ? undefined : item.participant_id === focus ? 'focus' : 'background'}
            />
          ))}
        {row.resource && <BlockLabels row={row} frame={frame} agenda={agenda} />}
        {row.resource && onAddAppointment && (
          <FreeSlots row={row} frame={frame} agenda={agenda} now={now ?? frame.start} onAdd={onAddAppointment} />
        )}
        {row.appointments.map((item) => {
          const activity = names.activity(item.study_id, item.activity_id)
          // En mitja hora només hi cap l'hora.
          const long = minutesBetween(item.start, item.end) > 30
          const withActivity = long ? `${formatTime(item.start)} ${activity}` : formatTime(item.start)
          const byParticipant = grouping === 'participant'
          return (
            <AppointmentBlock
              key={item.id}
              phone={item.modality === 'telefonica'}
              tone={appointmentTone(item)}
              title={byParticipant ? activity : patientLabel(item.participant_id)}
              detail={byParticipant ? formatTime(item.start) : withActivity}
              description={describeAppointment(item, names)}
              selected={item.id === selectedId}
              dimmed={focus !== undefined && item.participant_id !== focus}
              highlighted={focus !== undefined && item.participant_id === focus}
              dragId={onDropAppointment ? item.id : undefined}
              onClick={() => onSelect(item.id)}
              onMouseEnter={() => onHoverPatient?.(item.participant_id)}
              onMouseLeave={() => onHoverPatient?.(undefined)}
              className={cn('absolute z-10', BLOCK_HEIGHT)}
              style={{ ...position(item, frame), top: laneTop(laneOf.get(item.id) ?? 0) }}
            />
          )
        })}
      </div>
    </li>
  )
}

/** Fons gris on el recurs no està disponible i vermell on està bloquejat. */
function Availability({ row, frame, agenda }: { row: AgendaRow; frame: Range; agenda: AgendaResponse }) {
  const day = dayOf(frame.start)
  const ranges = availableRanges(agenda.slots.filter((slot) => slot.resource_id === row.id && dayOf(slot.start) === day))
  const blocks = agenda.blocks.filter((block) => block.resource_id === row.id)
  return (
    <>
      <p className="sr-only">
        {text.availableRanges(ranges.map((range) => text.range(formatTimeRange(range.start, range.end))))}
      </p>
      {gaps(ranges, frame).map((range) => (
        <div
          key={range.start}
          aria-hidden
          title={text.unavailable}
          className="absolute inset-y-0 bg-unavailable"
          style={position(range, frame) ?? undefined}
        />
      ))}
      {ranges.length === 0 && row.appointments.length === 0 && (
        <p aria-hidden className="absolute top-4 left-3.5 z-10 text-small text-ink-soft">
          {text.noServiceToday}
        </p>
      )}
      {blocks.map((block) => {
        const place = position(block, frame)
        return place && <div key={block.id} aria-hidden className="absolute inset-y-0 bg-critical-bg" style={place} />
      })}
    </>
  )
}

function BlockLabels({ row, frame, agenda }: { row: AgendaRow; frame: Range; agenda: AgendaResponse }) {
  return agenda.blocks
    .filter((block) => block.resource_id === row.id)
    .map((block) => {
      const label = text.blocked(block.reason, formatTime(block.end))
      const busy = row.appointments.map(({ start, end }) => ({ start, end: addMinutes(end, agenda.margin_after_min) }))
      const spot = labelSpot(block, busy)
      const place = spot && position(spot, frame)
      if (!position(block, frame)) return null
      return (
        <p
          key={block.id}
          title={label}
          style={place ?? undefined}
          className={
            place ? 'absolute inset-y-0 flex items-center overflow-hidden px-1.5 text-mini text-critical' : 'sr-only'
          }
        >
          <span className="line-clamp-2">{label}</span>
        </p>
      )
    })
}

/** Minuts que el recurs queda ocupat després de la cita. */
function Margin({
  item, minutes, frame, lane, state,
}: { item: Appointment; minutes: number; frame: Range; lane: number; state?: 'focus' | 'background' }) {
  const place = position({ start: item.end, end: addMinutes(item.end, minutes) }, frame)
  if (!place) return null
  return (
    <div
      aria-hidden
      title={lowerFirst(text.margin(minutes))}
      className={cn(
        'absolute rounded-r-block border border-l-0 border-dashed border-line-strong bg-page',
        state === 'focus' && 'border-2 border-l-0 border-brand-action bg-brand-soft',
        state === 'background' && 'opacity-45',
        BLOCK_HEIGHT,
      )}
      style={{ ...place, top: laneTop(lane) }}
    />
  )
}

/** Espais lliures del recurs: es marquen en verd i, amb un clic, s'hi crea una cita nova. */
function FreeSlots({ row, frame, agenda, now, onAdd }: {
  row: AgendaRow; frame: Range; agenda: AgendaResponse; now: string; onAdd: (start: NewAppointmentStart) => void
}) {
  const day = dayOf(frame.start)
  const busy = [
    ...row.appointments,
    ...agenda.blocks.filter((block) => block.resource_id === row.id && dayOf(block.start) === day),
  ]
  const slots = agenda.slots.filter((slot) => slot.resource_id === row.id && dayOf(slot.start) === day)
  const free = freeRanges(slots, busy, agenda.margin_after_min, now > frame.start ? now : frame.start)
  return (
    <>
      {free.map((range) => {
        const place = position(range, frame)
        if (!place) return null
        const label = formatTimeRange(range.start, range.end)
        return (
          <button
            key={range.start}
            type="button"
            title={`Espai lliure ${label}: clic per afegir una cita`}
            aria-label={`Espai lliure de ${row.name}, ${label}. Afegir una cita`}
            onClick={() => onAdd({ day, time: roundUp(range.start), resourceId: row.id, until: range.end })}
            className="group absolute inset-y-1 z-[5] flex items-center justify-center overflow-hidden rounded-block border border-dashed border-brand bg-brand-soft/60 text-mini font-semibold text-brand-strong hover:bg-brand-soft"
            style={place}
          >
            <span className="truncate px-1">+ Lliure</span>
          </button>
        )
      })}
    </>
  )
}

/** Hora d'inici arrodonida als 5 minuts següents. */
function roundUp(at: string): string {
  const [h, m] = at.slice(11, 16).split(':').map(Number) as [number, number]
  const total = Math.ceil((h * 60 + m) / 5) * 5
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export { roundUp }
