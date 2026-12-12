import { ArrowRightLeft, GripVertical } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { CapacityResource } from '@/api/contract'
import { useCan, useSession } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { addDays, addMinutes, formatDayMonthShort, formatTime, formatWeekday } from '@/lib/dates'
import { patientLabel } from '@/lib/patients'
import { upperFirst } from '@/lib/text'
import { cn } from '@/lib/utils'

/** Hora d'inici i durada de cada forat, per equip. */
const TIMING: Record<string, { start: string; step: number }> = {
  PET01: { start: '08:00', step: 110 },
  RM01: { start: '08:30', step: 75 },
}
const DEFAULT_TIMING = { start: '08:00', step: 90 }

interface Entry {
  patient: string
  activity: string
  risk: boolean
}
interface Slot {
  key: string
  resource: string
  day: string
  time: string
  entry: Entry | null
}
interface Moved {
  at: string
  by: string
  text: string
}

/** Reparteix les proves de cada setmana entre els dies de servei, amb la seva hora. */
function buildSchedule(resources: readonly CapacityResource[]) {
  const slots: Slot[] = []
  const waiting: (Entry & { resource: string; week: string })[] = []
  for (const resource of resources) {
    const timing = TIMING[resource.resource_id] ?? DEFAULT_TIMING
    const days = [...resource.weekdays].sort()
    for (const week of resource.weeks) {
      const perDay = days.map((_, index) => Math.floor(week.total_slots / days.length) + (index < week.total_slots % days.length ? 1 : 0))
      let used = 0
      days.forEach((weekday, index) => {
        const day = addDays(week.week_start, weekday - 1)
        for (let n = 0; n < perDay[index]!; n++) {
          const item = week.used[used]
          used += item ? 1 : 0
          slots.push({
            key: `${resource.resource_id}|${day}|${n}`,
            resource: resource.resource_id,
            day,
            time: addMinutes(`${day}T${timing.start}`, n * timing.step).slice(11),
            entry: item ? { patient: item.participant_id, activity: item.activity_id, risk: item.at_risk } : null,
          })
        }
      })
      // Les que no hi caben queden sense espai.
      for (const item of week.used.slice(used)) {
        waiting.push({ patient: item.participant_id, activity: item.activity_id, risk: true, resource: resource.resource_id, week: week.week_start })
      }
    }
  }
  return { slots, waiting }
}

export function DaySchedule({
  resources, activityName,
}: { resources: readonly CapacityResource[]; activityName: (id: string) => string }) {
  const can = useCan()
  const { now, user } = useSession()
  const editable = can('appointment:move')
  const initial = useMemo(() => buildSchedule(resources), [resources])
  const [slots, setSlots] = useState(initial.slots)
  const [waiting, setWaiting] = useState(initial.waiting)
  const [moves, setMoves] = useState<Moved[]>([])
  const weeks = resources[0]?.weeks.map((week) => week.week_start) ?? []
  const [week, setWeek] = useState(weeks[0] ?? '')
  const [dragging, setDragging] = useState<string | null>(null)

  const nameOf = (id: string) => resources.find((item) => item.resource_id === id)?.name ?? id
  const label = (slot: Slot) => `${upperFirst(formatWeekday(slot.day))} ${formatDayMonthShort(slot.day)}, ${formatTime(`${slot.day}T${slot.time}`)}`
  const log = (text: string) => setMoves((current) => [{ at: now, by: user.display_name, text }, ...current])

  /** source: clau d'un forat, o "w:<índex>" per a una prova sense espai. */
  const moveTo = (source: string, target: string) => {
    const to = slots.find((slot) => slot.key === target)
    if (!to || to.entry) return
    if (source.startsWith('w:')) {
      const index = Number(source.slice(2))
      const item = waiting[index]
      if (!item || item.resource !== to.resource) return
      setWaiting(waiting.filter((_, i) => i !== index))
      setSlots(slots.map((slot) => (slot.key === target ? { ...slot, entry: { ...item, risk: false } } : slot)))
      log(`${patientLabel(item.patient)} (${activityName(item.activity)}) col·locat a ${nameOf(to.resource)}, ${label(to)}.`)
      return
    }
    const from = slots.find((slot) => slot.key === source)
    if (!from?.entry || from.resource !== to.resource) return
    const entry = { ...from.entry, risk: false }
    setSlots(slots.map((slot) => (slot.key === source ? { ...slot, entry: null } : slot.key === target ? { ...slot, entry } : slot)))
    log(`${patientLabel(entry.patient)} passa de ${label(from)} a ${label(to)} (${nameOf(to.resource)}).`)
  }

  const freeFor = (resource: string) => slots.filter((slot) => slot.resource === resource && !slot.entry && slot.day >= now.slice(0, 10))

  return (
    <section className="mt-6">
      <div className="mb-2 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-section">Horari per dia i equip</h2>
          <p className="text-small text-ink-soft">
            Hora i pacient de cada forat.{' '}
            {editable && 'Arrossegueu un pacient a un forat lliure d’un altre dia, o feu servir «Moure a».'}
          </p>
        </div>
        <Select aria-label="Setmana" value={week} onChange={(event) => setWeek(event.target.value)} className="w-56">
          {weeks.map((start) => (
            <option key={start} value={start}>
              Setmana del {formatDayMonthShort(start)}
            </option>
          ))}
        </Select>
      </div>

      {waiting.length > 0 && (
        <div className="mb-3 rounded-control border border-critical/40 bg-critical-bg p-3">
          <p className="mb-2 text-item font-semibold text-critical">Pacients sense espai ({waiting.length})</p>
          <ul className="flex flex-wrap gap-2">
            {waiting.map((item, index) => (
              <li
                key={`${item.patient}-${item.resource}-${item.week}-${index}`}
                draggable={editable}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/x-forat', `w:${index}`)
                  setDragging(item.resource)
                }}
                onDragEnd={() => setDragging(null)}
                className="flex items-center gap-2 rounded-control border border-critical bg-surface px-2.5 py-1.5"
              >
                <span className="text-small">
                  <span className="font-semibold">{patientLabel(item.patient)}</span> · {nameOf(item.resource)} ·{' '}
                  {activityName(item.activity)} · setm. {formatDayMonthShort(item.week)}
                </span>
                {editable && <MoveTo options={freeFor(item.resource)} label={label} onPick={(key) => moveTo(`w:${index}`, key)} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${resources.length}, minmax(0, 1fr))` }}>
        {resources.map((resource) => {
          const days = [...new Set(slots.filter((slot) => slot.resource === resource.resource_id && slot.day >= week && slot.day < addDays(week, 7)).map((slot) => slot.day))]
          return (
            <div key={resource.resource_id} className="rounded-panel border border-line p-4">
              <h3 className="mb-3 text-item font-semibold">{resource.name}</h3>
              <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(days.length, 1)}, minmax(0, 1fr))` }}>
                {days.map((day) => (
                  <div key={day}>
                    <p className="mb-1.5 text-small font-semibold">
                      {upperFirst(formatWeekday(day))} {formatDayMonthShort(day)}
                    </p>
                    <ul className="flex flex-col gap-1.5">
                      {slots
                        .filter((slot) => slot.resource === resource.resource_id && slot.day === day)
                        .map((slot) => (
                          <li
                            key={slot.key}
                            draggable={editable && slot.entry !== null}
                            onDragStart={(event) => {
                              event.dataTransfer.setData('text/x-forat', slot.key)
                              setDragging(slot.resource)
                            }}
                            onDragEnd={() => setDragging(null)}
                            onDragOver={(event) => {
                              if (editable && !slot.entry && dragging === slot.resource) event.preventDefault()
                            }}
                            onDrop={(event) => {
                              event.preventDefault()
                              setDragging(null)
                              moveTo(event.dataTransfer.getData('text/x-forat'), slot.key)
                            }}
                            className={cn(
                              'flex items-center gap-2 rounded-control border px-2 py-1.5 text-small',
                              slot.entry
                                ? slot.entry.risk
                                  ? 'border-critical bg-critical-bg'
                                  : 'border-brand bg-brand-soft'
                                : 'border-dashed border-line-strong bg-surface text-ink-soft',
                              !slot.entry && dragging === slot.resource && 'border-brand bg-brand-soft/50',
                              editable && slot.entry && 'cursor-grab',
                            )}
                          >
                            <span className="w-11 shrink-0 font-semibold">{formatTime(`${slot.day}T${slot.time}`)}</span>
                            {slot.entry ? (
                              <>
                                {editable && <GripVertical className="size-3.5 shrink-0 text-ink-soft" aria-hidden />}
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-semibold">{patientLabel(slot.entry.patient)}</span>
                                  <span className="block truncate text-ink-soft">{activityName(slot.entry.activity)}</span>
                                  {slot.entry.risk && <span className="block text-critical">En risc: cal buscar un altre dia</span>}
                                  {editable && slot.entry.risk && (
                                    <span className="mt-1 block">
                                      <MoveTo options={freeFor(slot.resource)} label={label} onPick={(key) => moveTo(slot.key, key)} />
                                    </span>
                                  )}
                                </span>
                              </>
                            ) : (
                              <span>Lliure</span>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
                {days.length === 0 && <p className="text-small text-ink-soft">Sense servei aquesta setmana.</p>}
              </div>
            </div>
          )
        })}
      </div>

      {moves.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-small">
          {moves.map((move, index) => (
            <li key={index} className="text-brand-strong">
              {formatTime(move.at)} · {move.by}: {move.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function MoveTo({ options, label, onPick }: { options: Slot[]; label: (slot: Slot) => string; onPick: (key: string) => void }) {
  const [open, setOpen] = useState(false)
  if (options.length === 0) return <span className="text-ink-soft">Cap forat lliure</span>
  return open ? (
    <Select
      autoFocus
      aria-label="Moure a"
      className="h-7 w-48 text-small"
      defaultValue=""
      onChange={(event) => event.target.value && onPick(event.target.value)}
      onBlur={() => setOpen(false)}
    >
      <option value="">Tria un forat lliure</option>
      {options.map((slot) => (
        <option key={slot.key} value={slot.key}>
          {label(slot)}
        </option>
      ))}
    </Select>
  ) : (
    <Button variant="secondary" className="h-7 shrink-0 gap-1 px-2 text-small" onClick={() => setOpen(true)}>
      <ArrowRightLeft className="size-3.5" aria-hidden />
      Moure a
    </Button>
  )
}
