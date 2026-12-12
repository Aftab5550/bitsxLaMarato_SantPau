import { ArrowRightLeft } from 'lucide-react'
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
  const [res, setRes] = useState(resources[0]?.resource_id ?? '')
  const current = res || resources[0]?.resource_id || ''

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

      <div role="tablist" aria-label="Equip" className="mb-3 flex gap-2">
        {resources.map((resource) => {
          const mine = slots.filter((slot) => slot.resource === resource.resource_id && slot.day >= week && slot.day < addDays(week, 7))
          const busy = mine.filter((slot) => slot.entry).length
          const risk = mine.filter((slot) => slot.entry?.risk).length
          const on = resource.resource_id === current
          return (
            <button
              key={resource.resource_id}
              role="tab"
              aria-selected={on}
              onClick={() => setRes(resource.resource_id)}
              className={cn(
                'rounded-control border px-4 py-2 text-left',
                on ? 'border-brand-action bg-brand-soft' : 'border-line-strong bg-white',
              )}
            >
              <span className="block text-item font-semibold">{resource.name}</span>
              <span className="block text-small text-ink-soft">
                {busy} ocupats · {mine.length - busy} lliures
                {risk > 0 && <span className="font-semibold text-critical"> · {risk} en risc</span>}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mb-2 flex flex-wrap gap-4 text-small text-ink-soft">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-brand bg-brand-soft" />Ocupat</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-dashed border-line-strong bg-white" />Lliure</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-critical bg-critical-bg" />En risc</span>
      </div>

      {(() => {
        const mine = slots.filter((slot) => slot.resource === current && slot.day >= week && slot.day < addDays(week, 7))
        const days = [...new Set(mine.map((slot) => slot.day))].sort()
        const rows = Math.max(0, ...days.map((day) => mine.filter((slot) => slot.day === day).length))
        if (days.length === 0) return <p className="rounded-panel border border-line p-4 text-ink-soft">Sense servei aquesta setmana.</p>
        const cell = (day: string, n: number) => mine.filter((slot) => slot.day === day)[n]
        return (
          <div className="overflow-x-auto rounded-panel border border-line">
            <div className="grid min-w-160" style={{ gridTemplateColumns: `72px repeat(${days.length}, minmax(0, 1fr))` }}>
              <div className="border-b border-line bg-page p-2" />
              {days.map((day) => (
                <div key={day} className="border-b border-l border-line bg-page p-2 text-item font-semibold">
                  {upperFirst(formatWeekday(day))} <span className="font-normal text-ink-soft">{formatDayMonthShort(day)}</span>
                </div>
              ))}
              {Array.from({ length: rows }, (_, n) => (
                <div key={n} className="contents">
                  <div className="border-b border-line p-2 text-small font-semibold">
                    {(() => {
                      const first = days.map((day) => cell(day, n)).find(Boolean)
                      return first ? formatTime(`${first.day}T${first.time}`) : ''
                    })()}
                  </div>
                  {days.map((day) => {
                    const slot = cell(day, n)
                    return (
                      <div key={day} className="border-b border-l border-line p-1.5">
                        {slot && (
                          <div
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
                              'h-full min-h-14 rounded-control border px-2 py-1.5 text-small',
                              slot.entry
                                ? slot.entry.risk
                                  ? 'border-critical bg-critical-bg'
                                  : 'border-brand bg-brand-soft'
                                : 'border-dashed border-line-strong bg-white text-ink-soft',
                              !slot.entry && dragging === slot.resource && 'border-brand bg-brand-soft/50',
                              editable && slot.entry && 'cursor-grab',
                            )}
                          >
                            {slot.entry ? (
                              <>
                                <span className="block truncate font-semibold">{patientLabel(slot.entry.patient)}</span>
                                <span className="block truncate text-ink-soft">{activityName(slot.entry.activity)}</span>
                                {slot.entry.risk && <span className="block text-critical">En risc: cal un altre dia</span>}
                                {editable && slot.entry.risk && (
                                  <span className="mt-1 block">
                                    <MoveTo options={freeFor(slot.resource)} label={label} onPick={(key) => moveTo(slot.key, key)} />
                                  </span>
                                )}
                              </>
                            ) : (
                              <span>Lliure</span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )
      })()}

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
