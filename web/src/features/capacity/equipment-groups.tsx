import {
  Armchair, Brain, DoorOpen, Magnet, Radiation, ScanLine, Stethoscope, Syringe, TriangleAlert, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useAgenda, useCancelAppointment } from '@/api/agenda'
import type { AgendaResponse, Appointment, ISODate } from '@/api/contract'
import { useActivityNames } from '@/api/studies'
import { useCan, useSession } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { freeRanges, type Range } from '@/features/agenda/layout'
import { MoveDialog } from '@/features/agenda/move-dialog'
import { ca } from '@/i18n/ca'
import { addDays, dayOf, formatDayMonthShort, formatDayTime, formatTimeRange, formatWeekday, isoWeekday } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

interface Group {
  id: string
  name: string
  icon: LucideIcon
  resources: string[]
}

/** Equips mèdics i sales, separats. Totes les targetes tenen el mateix format i la mateixa informació. */
const EQUIPMENT: Group[] = [
  { id: 'pet', name: 'PET', icon: Radiation, resources: ['PET01'] },
  { id: 'rm', name: 'Ressonància (RM)', icon: Magnet, resources: ['RM01'] },
]
const ROOMS: Group[] = [
  { id: 'consultes', name: 'Consultes', icon: Stethoscope, resources: ['CON01', 'CON02'] },
  { id: 'npsala', name: 'Sales de neuropsicologia', icon: Brain, resources: ['NPSALA01', 'NPSALA02'] },
  { id: 'box', name: 'Boxes d’infermeria', icon: Syringe, resources: ['BOX01', 'BOX02'] },
  { id: 'infusio', name: 'Cadires d’infusió', icon: Armchair, resources: ['CAD01', 'CAD02'] },
  { id: 'imatge', name: 'Sales de PET i RM', icon: ScanLine, resources: ['PET_SALA', 'RM_SALA'] },
]
const MOVABLE = ['proposed', 'scheduled', 'confirmed']

/** Qui ha tret l'avís de cada anul·lació, i quan (demo). */
export const cancelReviews = createStore<Record<string, { by: string; at: string }>>({})

type Entry =
  | { kind: 'busy'; start: string; end: string; resource: string; item: Appointment }
  | { kind: 'free'; start: string; end: string; resource: string }
  | { kind: 'cancelled'; start: string; end: string; resource: string; item: Appointment }

/** Ocupació d'equips i sales: ocupat (amb el pacient), lliure i anul·lat (en vermell fins que algú en treu l'avís). */
export function EquipmentGroups() {
  const { now } = useSession()
  const today = dayOf(now)
  const agenda = useAgenda({ from: today, to: addDays(today, 7 * 26) })
  const reviews = useStore(cancelReviews)
  const [day, setDay] = useState<ISODate | 'all'>(today)
  const [moving, setMoving] = useState<Appointment>()
  const activity = useActivityNames()
  const data = agenda.data
  if (!data) return null

  const workdays: ISODate[] = []
  for (let date = today; workdays.length < 10; date = addDays(date, 1)) if (isoWeekday(date) <= 5) workdays.push(date)
  const resourceName = (id: string) => data.resources.find((item) => item.id === id)?.name ?? id
  const allGroups = [...EQUIPMENT, ...ROOMS]
  const watched = new Set(allGroups.flatMap((group) => group.resources))
  const pending = data.appointments
    .filter((item) => item.status === 'cancelled' && item.resource_ids.some((id) => watched.has(id)) && !reviews[item.id])
    .sort((a, b) => a.start.localeCompare(b.start))
  const reviewed = data.appointments
    .filter((item) => item.status === 'cancelled' && reviews[item.id])
    .sort((a, b) => reviews[b.id]!.at.localeCompare(reviews[a.id]!.at))

  const card = (group: Group) => (
    <GroupCard
      key={group.id}
      group={group}
      data={data}
      day={day}
      now={now}
      resourceName={resourceName}
      activity={activity}
      onMove={setMoving}
    />
  )

  return (
    <section aria-labelledby="equips" className="mt-6">
      <p id="equips" className="mb-3 text-small text-ink-soft">
        Per a cada equip i sala: els espais ocupats i per quin pacient, els espais lliures i les anul·lacions. Una anul·lació
        surt en vermell fins que algú la revisa, la treu i la marca.
      </p>

      {pending.length > 0 && (
        <div role="status" className="mb-3 rounded-panel border border-critical bg-critical-bg px-4 py-3">
          <p className="flex items-center gap-2 text-item font-semibold text-critical">
            <TriangleAlert className="size-5" aria-hidden />
            {pending.length === 1 ? 'Hi ha 1 cita anul·lada per revisar' : `Hi ha ${pending.length} cites anul·lades per revisar`}
          </p>
          <ul className="mt-1.5 grid gap-1">
            {pending.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 text-small">
                <button type="button" className="font-semibold underline" onClick={() => setDay(dayOf(item.start))}>
                  {formatWeekday(item.start)} {formatDayMonthShort(item.start)}, {formatTimeRange(item.start, item.end)}
                </button>
                <span>
                  {patientLabel(item.participant_id)} · {activity(item.study_id, item.activity_id)} ·{' '}
                  {item.resource_ids.filter((id) => watched.has(id)).map(resourceName).join(', ')}
                </span>
                {item.cancelled && <span className="text-ink-soft">Motiu: {item.cancelled.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Dia">
        {workdays.map((date) => (
          <button
            key={date}
            type="button"
            aria-pressed={day === date}
            onClick={() => setDay(date)}
            className={cn(
              'rounded-control border px-2.5 py-1 text-small',
              day === date ? 'border-brand bg-brand-soft font-semibold text-brand-strong' : 'border-line hover:border-brand',
            )}
          >
            {date === today ? 'Avui' : formatWeekday(date)} {formatDayMonthShort(date)}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={day === 'all'}
          onClick={() => setDay('all')}
          className={cn(
            'rounded-control border px-2.5 py-1 text-small',
            day === 'all' ? 'border-brand bg-brand-soft font-semibold text-brand-strong' : 'border-line hover:border-brand',
          )}
        >
          Totes les properes
        </button>
      </div>

      <h3 className="mb-2 flex items-center gap-2 text-item font-semibold">
        <Radiation className="size-4 text-ink-soft" aria-hidden /> Equips mèdics
      </h3>
      <div className="grid gap-3 lg:grid-cols-2">{EQUIPMENT.map(card)}</div>
      <h3 className="mt-5 mb-2 flex items-center gap-2 text-item font-semibold">
        <DoorOpen className="size-4 text-ink-soft" aria-hidden /> Sales
      </h3>
      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">{ROOMS.map(card)}</div>

      {reviewed.length > 0 && (
        <section className="mt-4 rounded-panel border border-line px-4 py-3">
          <h3 className="text-item font-semibold">Registre d’anul·lacions revisades</h3>
          <ul className="mt-1.5 grid gap-1">
            {reviewed.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 text-small">
                <span aria-hidden className="grid size-4 place-items-center rounded-[3px] bg-brand-action text-[10px] font-bold text-white">
                  ✓
                </span>
                <span className="font-semibold">
                  {formatWeekday(item.start)} {formatDayMonthShort(item.start)}, {formatTimeRange(item.start, item.end)}
                </span>
                <span>
                  {patientLabel(item.participant_id)} · {activity(item.study_id, item.activity_id)}
                </span>
                <span className="text-ink-soft">
                  Treta per {reviews[item.id]!.by}, {formatDayTime(reviews[item.id]!.at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {moving && (
        <MoveDialog
          key={moving.id}
          open
          onOpenChange={(value) => !value && setMoving(undefined)}
          item={moving}
          title={ca.move.title(patientLabel(moving.participant_id), activity(moving.study_id, moving.activity_id))}
          current={formatDayTime(moving.start)}
          resources={data.resources}
          agendaVersion={data.agenda_version}
          onMoved={() => setMoving(undefined)}
        />
      )}
    </section>
  )
}

function GroupCard({
  group, data, day, now, resourceName, activity, onMove,
}: {
  group: Group
  data: AgendaResponse
  day: ISODate | 'all'
  now: string
  resourceName: (id: string) => string
  activity: (studyId: string, activityId: string) => string
  onMove: (item: Appointment) => void
}) {
  const can = useCan()
  const { user } = useSession()
  const reviews = useStore(cancelReviews)
  const cancel = useCancelAppointment()
  const [broken, setBroken] = useState('')
  const [cancelling, setCancelling] = useState<string>()
  const [reason, setReason] = useState('')
  const Icon = group.icon
  const onDay = (at: string) => day === 'all' || dayOf(at) === day
  const mine = (item: Appointment) => item.resource_ids.some((id) => group.resources.includes(id))
  const resourceOf = (item: Appointment) => item.resource_ids.find((id) => group.resources.includes(id))!

  const entries: Entry[] = []
  for (const item of data.appointments) {
    if (!mine(item) || !onDay(item.start)) continue
    if (item.status === 'cancelled') {
      if (day !== 'all' || !reviews[item.id]) entries.push({ kind: 'cancelled', start: item.start, end: item.end, resource: resourceOf(item), item })
    } else if (item.end >= now) {
      entries.push({ kind: 'busy', start: item.start, end: item.end, resource: resourceOf(item), item })
    }
  }
  if (day !== 'all') {
    for (const resource of group.resources) {
      const busy: Range[] = [
        ...data.appointments.filter((item) => item.status !== 'cancelled' && item.resource_ids.includes(resource) && dayOf(item.start) === day),
        ...data.blocks.filter((block) => block.resource_id === resource && dayOf(block.start) === day),
      ]
      const slots = data.slots.filter((slot) => slot.resource_id === resource && dayOf(slot.start) === day)
      const from = now > `${day}T00:00` ? now : `${day}T00:00`
      for (const range of freeRanges(slots, busy, data.margin_after_min, from))
        entries.push({ kind: 'free', start: range.start, end: range.end, resource })
    }
  }
  entries.sort((a, b) => a.start.localeCompare(b.start) || a.resource.localeCompare(b.resource))
  const count = (kind: Entry['kind']) =>
    entries.filter((entry) => entry.kind === kind && !(entry.kind === 'cancelled' && reviews[entry.item.id])).length

  return (
    <article className="flex flex-col rounded-panel border border-line bg-surface">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2.5">
        <Icon className="size-5 text-brand-action" aria-hidden />
        <h4 className="flex-1 text-item font-semibold">
          {group.name}
          <span className="ml-1.5 font-normal text-small text-ink-soft">{group.resources.map(resourceName).join(', ')}</span>
        </h4>
        <span className="flex gap-1.5 text-small">
          <span className="rounded-full bg-info-bg px-2 py-0.5">{count('busy')} {count('busy') === 1 ? 'ocupat' : 'ocupats'}</span>
          {day !== 'all' && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-brand-strong">{count('free')} {count('free') === 1 ? 'lliure' : 'lliures'}</span>}
          {count('cancelled') > 0 && (
            <span className="rounded-full bg-critical-bg px-2 py-0.5 font-semibold text-critical">{count('cancelled')} {count('cancelled') === 1 ? 'anul·lat' : 'anul·lats'}</span>
          )}
        </span>
      </header>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2 text-small">
        <TriangleAlert className="size-4 text-warning" aria-hidden />
        <label htmlFor={`avaria-${group.id}`}>Avaria o tancament el dia</label>
        <Input
          id={`avaria-${group.id}`}
          type="date"
          value={broken}
          onChange={(event) => setBroken(event.target.value)}
          className="h-7 w-36 text-small"
        />
        {broken && (
          <button type="button" className="text-brand-action underline" onClick={() => setBroken('')}>
            Treure
          </button>
        )}
      </div>
      <ul className="max-h-96 divide-y divide-line overflow-y-auto">
        {entries.length === 0 && (
          <li className="px-3.5 py-3 text-small text-ink-soft">
            {day === 'all' ? 'Cap ocupació prevista.' : 'Sense servei aquest dia.'}
          </li>
        )}
        {entries.map((entry) => {
          const when = (
            <div className="w-24 shrink-0">
              {day === 'all' && (
                <p className="text-small font-semibold">
                  {formatWeekday(entry.start)} {formatDayMonthShort(entry.start)}
                </p>
              )}
              <p className={cn('text-small', day === 'all' ? 'text-ink-soft' : 'font-semibold')}>
                {formatTimeRange(entry.start, entry.end)}
              </p>
            </div>
          )
          if (entry.kind === 'free') {
            return (
              <li key={`free-${entry.resource}-${entry.start}`} className="flex items-center gap-2 bg-brand-soft/40 px-3.5 py-1.5">
                {when}
                <span className="rounded-block border border-dashed border-brand px-1.5 text-small font-semibold text-brand-strong">Lliure</span>
                <span className="truncate text-small text-ink-soft">{resourceName(entry.resource)}</span>
              </li>
            )
          }
          const item = entry.item
          if (entry.kind === 'cancelled') {
            const review = reviews[item.id]
            return (
              <li key={item.id} className={cn('flex items-start gap-2 px-3.5 py-2', review ? 'bg-surface' : 'bg-critical-bg')}>
                {when}
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-item', review ? 'text-ink-soft line-through' : 'text-critical')}>
                    {patientLabel(item.participant_id)}
                  </p>
                  <p className="truncate text-small text-ink-soft">
                    {activity(item.study_id, item.activity_id)} · {resourceName(entry.resource)}
                  </p>
                  {!review && (
                    <p className="flex items-center gap-1 text-small font-semibold text-critical">
                      <TriangleAlert className="size-3.5" aria-hidden />
                      Anul·lada{item.cancelled ? `: ${item.cancelled.reason} (${item.cancelled.by})` : ''}. Cal treure-la.
                    </p>
                  )}
                  <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-small">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--color-brand-action)]"
                      checked={review !== undefined}
                      onChange={(event) =>
                        cancelReviews.set((current) => {
                          const next = { ...current }
                          if (event.target.checked) next[item.id] = { by: user.display_name, at: now }
                          else delete next[item.id]
                          return next
                        })
                      }
                    />
                    {review ? (
                      <span>
                        Treta i revisada per <span className="font-semibold">{review.by}</span>, {formatDayTime(review.at)}
                      </span>
                    ) : (
                      'Treta i revisada'
                    )}
                  </label>
                </div>
              </li>
            )
          }
          const affected = broken !== '' && dayOf(item.start) === broken
          const canMove = can('appointment:move') && MOVABLE.includes(item.status)
          return (
            <li key={item.id} className={cn('px-3.5 py-2', affected && 'bg-critical-bg')}>
              <div className="flex items-center gap-2">
                {when}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-item">
                    <span className="mr-1 rounded-full bg-info-bg px-1.5 text-mini font-semibold">Ocupat</span>
                    {patientLabel(item.participant_id)}
                  </p>
                  <p className="truncate text-small text-ink-soft">
                    {activity(item.study_id, item.activity_id)} · {resourceName(entry.resource)}
                  </p>
                  {affected && <p className="text-small font-semibold text-critical">Afectada per l’avaria: cal moure-la</p>}
                </div>
                {canMove && (
                  <span className="flex shrink-0 gap-1">
                    <Button variant={affected ? 'primary' : 'secondary'} className="h-7 px-2 text-small" onClick={() => onMove(item)}>
                      Moure
                    </Button>
                    <Button
                      variant="quiet"
                      className="h-7 px-2 text-small text-critical"
                      onClick={() => {
                        setCancelling(cancelling === item.id ? undefined : item.id)
                        setReason('')
                      }}
                    >
                      Anul·lar
                    </Button>
                  </span>
                )}
              </div>
              {cancelling === item.id && (
                <form
                  className="mt-2 flex flex-wrap items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    cancel.mutate({ appointment_id: item.id, reason }, { onSuccess: () => setCancelling(undefined) })
                  }}
                >
                  <Input
                    aria-label="Motiu de l’anul·lació"
                    placeholder="Motiu de l’anul·lació"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-7 min-w-0 flex-1 text-small"
                  />
                  <Button type="submit" className="h-7 px-2 text-small" disabled={!reason.trim() || cancel.isPending}>
                    Anul·lar la cita
                  </Button>
                  <ActionError error={cancel.error} />
                </form>
              )}
            </li>
          )
        })}
      </ul>
    </article>
  )
}
