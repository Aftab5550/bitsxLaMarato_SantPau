import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { AgendaResponse, Appointment, ISODate } from '@/api/contract'
import { AppointmentBlock } from '@/components/appointment-block'
import { ca } from '@/i18n/ca'
import { addMinutes, dayOf, formatTime, formatTimeRange, minutesBetween } from '@/lib/dates'
import { lowerFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { assignLanes, availableRanges, axisRange, dayAxis, gaps, hoursOf, labelSpot, position, type Range } from './layout'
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
}

export function DayGrid({ day, agenda, grouping, rows, spaces, names, selectedId, onSelect }: DayGridProps) {
  const [open, setOpen] = useState(false)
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

interface RowProps extends Pick<DayGridProps, 'agenda' | 'grouping' | 'names' | 'selectedId' | 'onSelect'> {
  row: AgendaRow
  frame: Range
  hours: number
}

function Row({ row, frame, hours, agenda, grouping, names, selectedId, onSelect }: RowProps) {
  const { lanes, laneOf } = assignLanes(row.appointments)
  return (
    <li className="flex border-b border-line last:border-b-0">
      <div className={cn(NAME, 'py-2 pr-1 pl-3.5 short:py-0.5')}>
        <h2 className="truncate text-item" title={row.name}>
          {row.name}
        </h2>
        {row.detail && <p className="text-small text-ink-soft">{row.detail}</p>}
      </div>
      <div className="relative min-w-0 flex-1" style={{ height: `calc(var(--lane) * ${lanes})` }}>
        {row.resource && <Availability row={row} frame={frame} agenda={agenda} />}
        <div aria-hidden className="absolute inset-0 flex">
          {Array.from({ length: hours }, (_, index) => (
            <span key={index} className="flex-1 border-l border-line first:border-l-0" />
          ))}
        </div>
        {row.resource &&
          row.appointments.map((item) => (
            <Margin key={item.id} item={item} minutes={agenda.margin_after_min} frame={frame} lane={laneOf.get(item.id) ?? 0} />
          ))}
        {row.resource && <BlockLabels row={row} frame={frame} agenda={agenda} />}
        {row.appointments.map((item) => {
          const activity = names.activity(item.study_id, item.activity_id)
          // En mitja hora només hi cap l'hora.
          const long = minutesBetween(item.start, item.end) > 30
          const withActivity = long ? `${formatTime(item.start)} ${activity}` : formatTime(item.start)
          const byParticipant = grouping === 'participant'
          return (
            <AppointmentBlock
              key={item.id}
              tone={appointmentTone(item)}
              title={byParticipant ? activity : item.participant_id}
              detail={byParticipant ? formatTime(item.start) : withActivity}
              description={describeAppointment(item, names)}
              selected={item.id === selectedId}
              onClick={() => onSelect(item.id)}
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
function Margin({ item, minutes, frame, lane }: { item: Appointment; minutes: number; frame: Range; lane: number }) {
  const place = position({ start: item.end, end: addMinutes(item.end, minutes) }, frame)
  if (!place) return null
  return (
    <div
      aria-hidden
      title={lowerFirst(text.margin(minutes))}
      className={cn('absolute rounded-r-block border border-l-0 border-dashed border-line-strong bg-page', BLOCK_HEIGHT)}
      style={{ ...place, top: laneTop(lane) }}
    />
  )
}
