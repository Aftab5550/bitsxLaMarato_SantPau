import { patientLabel } from '@/lib/patients'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { AgendaResponse, ISODate, ISODateTime } from '@/api/contract'
import { AppointmentBlock } from '@/components/appointment-block'
import { ScrollTable } from '@/components/scroll-table'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayShort, formatTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { availableRanges, freeRanges } from './layout'
import { roundUp } from './day-grid'
import type { NewAppointmentStart } from './new-appointment-dialog'
import { appointmentTone, describeAppointment, spaceConflicts, type AgendaNames, type AgendaRow, type Grouping } from './rows'

const text = ca.agenda

interface WeekGridProps {
  days: readonly ISODate[]
  now: ISODateTime
  agenda: AgendaResponse
  grouping: Grouping
  rows: readonly AgendaRow[]
  spaces: readonly AgendaRow[]
  names: AgendaNames
  countOf: (day: ISODate) => number
  selectedId: string | undefined
  onSelect: (id: string) => void
  onOpenDay: (day: ISODate) => void
  /** Pacient triat: les seves cites destaquen i les altres queden apagades. */
  focus?: string
  /** Deixar anar una cita en una altra cel·la. */
  onDropAppointment?: (id: string, day: ISODate, resourceId: string | undefined, time?: string) => void
  onHoverPatient?: (id: string | undefined) => void
  openSpaces?: boolean
  /** Clic en un espai lliure: cita nova. */
  onAddAppointment?: (start: NewAppointmentStart) => void
}

export function WeekGrid({ days, now, countOf, onOpenDay, rows, spaces, openSpaces, ...cells }: WeekGridProps) {
  const [toggled, setOpen] = useState<boolean>()
  const open = toggled ?? Boolean(openSpaces)
  const row = (item: AgendaRow) => <WeekRow key={item.id} row={item} days={days} now={now} {...cells} />
  return (
    <ScrollTable className="min-h-60 rounded-panel border border-line">
      <table className="w-full min-w-215 table-fixed border-collapse text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="w-37.5" />
            {days.map((day) => {
              const today = day === dayOf(now)
              return (
                <th
                  key={day}
                  scope="col"
                  aria-current={today ? 'date' : undefined}
                  className={cn('h-11 border-l border-line px-2.5 font-normal', today && 'bg-brand-soft!')}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDay(day)}
                    className="flex w-full items-baseline gap-2 rounded-block whitespace-nowrap"
                  >
                    <span className={cn('text-item', today && 'text-brand-strong')}>
                      {today ? text.today(formatDayShort(day)) : formatDayShort(day)}
                    </span>
                    <span className="truncate text-small text-ink-soft">{text.appointments(countOf(day))}</span>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map(row)}
          {spaces.length > 0 && (
            <tr className="border-b border-line last:border-b-0">
              <td colSpan={days.length + 1}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                  className="flex h-9.5 w-full items-center gap-2 px-3.5 text-item"
                >
                  <ChevronRight className={cn('size-4 text-ink-soft', open && 'rotate-90')} aria-hidden />
                  {text.spaces(spaces.length, spaceConflicts(spaces, cells.agenda))}
                </button>
              </td>
            </tr>
          )}
          {open && spaces.map(row)}
        </tbody>
      </table>
    </ScrollTable>
  )
}

type WeekRowProps = Pick<WeekGridProps, 'days' | 'now' | 'agenda' | 'grouping' | 'names' | 'selectedId' | 'onSelect' | 'focus' | 'onDropAppointment' | 'onHoverPatient' | 'onAddAppointment'> & {
  row: AgendaRow
}

function WeekRow({ row, days, now, agenda, grouping, names, selectedId, onSelect, focus, onDropAppointment, onHoverPatient, onAddAppointment }: WeekRowProps) {
  const reserved =
    focus !== undefined &&
    row.appointments.some((item) => item.participant_id === focus && days.includes(dayOf(item.start)))
  return (
    <tr className="border-b border-line last:border-b-0">
      <th
        scope="row"
        className={cn(
          'h-15.75 px-3.5 py-2 short:h-12 short:py-1 align-top font-normal',
          reserved && 'bg-brand-soft shadow-[inset_4px_0_0_var(--color-brand)]',
        )}
      >
        <span className={cn('block truncate text-item', reserved && 'font-semibold text-brand-strong')} title={row.name}>
          {row.name}
        </span>
        {row.detail && <span className="block text-small text-ink-soft">{row.detail}</span>}
      </th>
      {days.map((day) => {
        const closed =
          row.resource !== undefined &&
          availableRanges(agenda.slots.filter((slot) => slot.resource_id === row.id && dayOf(slot.start) === day)).length === 0
        const items = row.appointments.filter((item) => dayOf(item.start) === day)
        return (
          <td
            key={day}
            className={cn('border-l border-line p-1.5 align-top short:p-1', closed && 'bg-unavailable')}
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
              if (id && onDropAppointment) {
                event.preventDefault()
                onDropAppointment(id, day, row.resource?.id)
              }
            }}
          >
            {closed && <p className="text-small text-ink-soft">{text.noService}</p>}
            <div className="@container">
              {/* Amb el panell obert el dia és estret: una cita per línia, perquè l'hora no es talli. */}
              <ul className="grid gap-1 @min-[144px]:grid-cols-2">
                {items.map((item) => {
                  const time = formatTime(item.start)
                  return (
                    <li key={item.id} className="min-w-0">
                      <AppointmentBlock
                        phone={item.modality === 'telefonica'}
                        tone={appointmentTone(item)}
                        title={
                          grouping === 'participant'
                            ? `${time} ${names.activity(item.study_id, item.activity_id)}`
                            : `${patientLabel(item.participant_id)} ${time}`
                        }
                        description={describeAppointment(item, names)}
                        selected={item.id === selectedId}
                        dimmed={focus !== undefined && item.participant_id !== focus}
                        highlighted={focus !== undefined && item.participant_id === focus}
                        dragId={onDropAppointment ? item.id : undefined}
                        onClick={() => onSelect(item.id)}
                        onMouseEnter={() => onHoverPatient?.(item.participant_id)}
                        onMouseLeave={() => onHoverPatient?.(undefined)}
                        className="h-6 w-full px-[3px] short:h-5.5"
                      />
                    </li>
                  )
                })}
              </ul>
              {!closed && row.resource && onAddAppointment && (
                <FreeChips row={row} day={day} now={now} agenda={agenda} onAdd={onAddAppointment} />
              )}
            </div>
          </td>
        )
      })}
    </tr>
  )
}

/** Espais lliures del dia en una cel·la de la setmana: n'ensenya dos i compta la resta. */
function FreeChips({ row, day, now, agenda, onAdd }: {
  row: AgendaRow; day: ISODate; now: ISODateTime; agenda: AgendaResponse; onAdd: (start: NewAppointmentStart) => void
}) {
  const busy = [
    ...row.appointments.filter((item) => dayOf(item.start) === day),
    ...agenda.blocks.filter((block) => block.resource_id === row.id && dayOf(block.start) === day),
  ]
  const slots = agenda.slots.filter((slot) => slot.resource_id === row.id && dayOf(slot.start) === day)
  const free = freeRanges(slots, busy, agenda.margin_after_min, now > `${day}T00:00` ? now : `${day}T00:00`)
  if (free.length === 0) return null
  const shown = free.slice(0, 2)
  return (
    <ul className="mt-1 flex flex-wrap gap-1">
      {shown.map((range) => (
        <li key={range.start}>
          <button
            type="button"
            title={`Espai lliure ${formatTime(range.start)}–${formatTime(range.end)}: clic per afegir una cita`}
            onClick={() => onAdd({ day, time: roundUp(range.start), resourceId: row.id, until: range.end })}
            className="rounded-block border border-dashed border-brand bg-brand-soft/60 px-1.5 text-mini font-semibold text-brand-strong hover:bg-brand-soft"
          >
            + {formatTime(range.start)}–{formatTime(range.end)}
          </button>
        </li>
      ))}
      {free.length > shown.length && (
        <li className="text-mini text-brand-strong" title={free.slice(2).map((range) => `${formatTime(range.start)}–${formatTime(range.end)}`).join(', ')}>
          +{free.length - shown.length} lliures
        </li>
      )}
    </ul>
  )
}
