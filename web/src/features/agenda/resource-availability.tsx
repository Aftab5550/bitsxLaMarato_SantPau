import { CircleCheck, Building2, ChevronDown, Cpu, TriangleAlert, Wrench } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useCancelAppointment } from '@/api/agenda'
import { useCreateBlock } from '@/api/capacity'
import type { AgendaResponse, Appointment, ISODate, Resource } from '@/api/contract'
import { canSeeResource } from '@/app/permissions'
import { useCan, useSession } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDayLong } from '@/lib/dates'
import { patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

/**
 * Disponibilitat diària d'equips i sales dins de l'Agenda.
 * Si un equip falla es marca l'avaria (bloqueig del recurs) i, si cal, s'anul·len les cites afectades
 * perquè l'agenda del metge quedi lliure i es pugui fer servir aquell temps amb un altre recurs.
 */

const minutes = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 60000
const hhmm = (at: string) => at.slice(11, 16)
const dot = (time: string) => time.replace(':', '.')
const hours = (min: number) => {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return m ? `${h} h ${m} min` : `${h} h`
}
const overlaps = (a0: string, a1: string, b0: string, b1: string) => a0 < b1 && b0 < a1

interface Props {
  data: AgendaResponse
  day: ISODate
  /** false: sempre obert, sense botó per plegar (fulla pròpia). */
  collapsible?: boolean
}

export function ResourceAvailability({ data, day, collapsible = true }: Props) {
  const { user, now } = useSession()
  const can = useCan()
  const [open, setOpen] = useState(true)
  const [editing, setEditing] = useState<{ id: string; from?: string; to?: string } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const resources = data.resources.filter((r) => r.kind !== 'staff' && canSeeResource(user, r))
  const active = data.appointments.filter((a) => a.status !== 'cancelled' && a.start.slice(0, 10) === day)
  const staffName = (a: Appointment) =>
    a.resource_ids.map((id) => data.resources.find((r) => r.id === id)).find((r) => r?.kind === 'staff')?.name

  const infoOf = (resource: Resource) => {
    const slots = data.slots.filter((s) => s.resource_id === resource.id && s.start.slice(0, 10) === day)
    const blocks = data.blocks.filter((b) => b.resource_id === resource.id && b.start.slice(0, 10) === day)
    const appts = active.filter((a) => a.resource_ids.includes(resource.id))
    const total = slots.reduce((sum, s) => sum + minutes(s.start, s.end), 0)
    const busy = appts.reduce((sum, a) => sum + minutes(a.start, a.end), 0)
    const blocked = blocks.reduce((sum, b) => sum + minutes(b.start, b.end), 0)
    const from = slots.map((s) => s.start).sort()[0]
    const to = slots.map((s) => s.end).sort().at(-1)
    const affected = appts.filter((a) => blocks.some((b) => overlaps(a.start, a.end, b.start, b.end)))
    return { slots, blocks, appts, total, free: Math.max(0, total - busy - blocked), from, to, affected }
  }

  const infos = resources.map((r) => ({ resource: r, ...infoOf(r) }))
  const broken = infos.filter((i) => i.blocks.length > 0).length
  const ordered = [
    ...infos.filter((i) => i.resource.kind === 'equipment'),
    ...infos.filter((i) => i.resource.kind === 'space'),
  ]
  const editingInfo = infos.find((i) => i.resource.id === editing?.id)

  // Eix horari: de la primera a l'última hora amb servei (mínim 8 a 15).
  const allSlots = infos.flatMap((i) => i.slots)
  const startHour = Math.min(8, ...allSlots.map((s) => Number(s.start.slice(11, 13))))
  const endHour = Math.max(15, ...allSlots.map((s) => Math.ceil(Number(s.end.slice(11, 13)) + Number(s.end.slice(14, 16)) / 60)))
  const frameStart = `${day}T${String(startHour).padStart(2, '0')}:00`
  const span = (endHour - startHour) * 60
  const pos = (start: string, end: string) => {
    const left = Math.max(0, minutes(frameStart, start))
    const right = Math.min(span, minutes(frameStart, end))
    return { left: `${(left / span) * 100}%`, width: `${(Math.max(0, right - left) / span) * 100}%` }
  }
  const hoursList = Array.from({ length: endHour - startHour }, (_, i) => startHour + i)
  const timeAt = (fraction: number) => {
    const total = startHour * 60 + Math.floor((fraction * span) / 30) * 30
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }
  const plus = (time: string, add: number) => {
    const [h, m] = time.split(':').map(Number) as [number, number]
    const total = Math.min(endHour * 60, h * 60 + m + add)
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }

  return (
    <section className="mb-4 shrink-0 rounded-panel border border-line" aria-label="Disponibilitat d’equips i sales del dia">
      <button
        type="button"
        aria-expanded={open}
        disabled={!collapsible}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left"
      >
        {collapsible && <ChevronDown className={cn('size-4 text-ink-soft transition-transform', !open && '-rotate-90')} aria-hidden />}
        <span className="text-item font-semibold">Disponibilitat d’equips i sales · {formatDayLong(day)}</span>
        {broken > 0 ? (
          <span className="ml-2 rounded-full bg-critical-bg px-2 text-small font-semibold text-critical">{broken} fora de servei</span>
        ) : (
          <span className="ml-2 text-small text-ink-soft">Tot en servei</span>
        )}
      </button>

      {(open || !collapsible) && (
        <div className="border-t border-line">
          {message && (
            <p role="status" className="mx-4 mt-3 flex items-center gap-2 rounded-control bg-brand-soft px-3 py-2 text-small font-semibold text-brand-strong">
              <CircleCheck className="size-4" aria-hidden /> {message}
            </p>
          )}

          <div className="overflow-x-auto">
            <div className="min-w-[900px]">
              {/* Capçalera d'hores, com a l'agenda de pacients */}
              <div className="flex border-b border-line">
                <div className="w-56 shrink-0 border-r border-line px-4 py-1.5 text-mini font-semibold text-ink-soft">Equip o sala</div>
                <div className="relative h-7 flex-1">
                  {hoursList.map((h, i) => (
                    <span key={h} className="absolute top-1.5 pl-1 text-mini text-ink-soft" style={{ left: `${(i / hoursList.length) * 100}%` }}>
                      {h}.00
                    </span>
                  ))}
                </div>
              </div>
              {ordered.map((info, index) => {
                const { resource, blocks, slots, appts, free } = info
                const down = blocks.length > 0
                const canEdit = can('availability:edit', { group: resource.group })
                const firstSpace = resource.kind === 'space' && ordered[index - 1]?.resource.kind === 'equipment'
                const Icon = resource.kind === 'equipment' ? Cpu : Building2
                return (
                  <div key={resource.id} className={cn('flex border-b border-line last:border-b-0', firstSpace && 'border-t-2 border-t-line-strong')}>
                    <div className={cn('flex w-56 shrink-0 flex-col justify-center gap-0.5 border-r border-line px-4 py-2', down && 'bg-critical-bg')}>
                      <span className="flex items-center gap-1.5">
                        <Icon className="size-3.5 shrink-0 text-ink-soft" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-item font-semibold">{resource.name}</span>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-1.5 text-mini font-semibold',
                            down ? 'bg-critical text-white' : slots.length === 0 ? 'bg-line text-ink-soft' : 'bg-brand-soft text-brand-strong',
                          )}
                        >
                          {down ? 'Avariat' : slots.length === 0 ? 'Sense servei' : 'Disponible'}
                        </span>
                      </span>
                      {slots.length > 0 && (
                        <span className="text-mini text-ink-soft">
                          {appts.length} {appts.length === 1 ? 'cita' : 'cites'} · {hours(free)} lliures
                        </span>
                      )}
                      {canEdit && slots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => { setEditing(editing?.id === resource.id ? null : { id: resource.id }); setMessage(null) }}
                          className="flex items-center gap-1 self-start text-mini font-semibold text-brand-action hover:text-brand-strong"
                        >
                          <Wrench className="size-3" aria-hidden /> {down ? 'Gestionar l’avaria' : 'Canviar disponibilitat'}
                        </button>
                      )}
                    </div>
                    <div
                      className={cn('relative h-16 flex-1 bg-unavailable', canEdit && slots.length > 0 && 'cursor-pointer')}
                      title={canEdit && slots.length > 0 ? 'Clic per marcar una avaria o canviar la disponibilitat en aquesta hora' : undefined}
                      onClick={(event) => {
                        if (!canEdit || slots.length === 0) return
                        const rect = event.currentTarget.getBoundingClientRect()
                        const from = timeAt((event.clientX - rect.left) / rect.width)
                        setEditing({ id: resource.id, from, to: plus(from, 60) })
                        setMessage(null)
                      }}
                    >
                      {hoursList.map((h, i) => (
                        <span key={h} aria-hidden className="absolute inset-y-0 border-l border-line/70" style={{ left: `${(i / hoursList.length) * 100}%` }} />
                      ))}
                      {slots.length === 0 && (
                        <span className="absolute inset-y-0 left-3 flex items-center text-small text-ink-soft">Sense servei aquest dia</span>
                      )}
                      {slots.map((s) => (
                        <span key={s.start} aria-hidden className="absolute inset-y-1 rounded-block border border-dashed border-brand bg-brand-soft/50" style={pos(s.start, s.end)} />
                      ))}
                      {appts.map((a) => (
                        <span
                          key={a.id}
                          title={`${dot(hhmm(a.start))} a ${dot(hhmm(a.end))} · ${patientLabel(a.participant_id)}${staffName(a) ? ` · ${staffName(a)}` : ''}`}
                          className={cn(
                            'absolute top-1.5 z-[3] h-9 overflow-hidden rounded-block border-l-4 px-1.5 py-0.5 text-mini leading-tight',
                            blocks.some((b) => overlaps(a.start, a.end, b.start, b.end))
                              ? 'border-critical bg-surface text-critical'
                              : 'border-info bg-info-bg text-ink',
                          )}
                          style={pos(a.start, a.end)}
                        >
                          <span className="block truncate font-semibold">{a.participant_id}</span>
                          <span className="block truncate">{dot(hhmm(a.start))}</span>
                        </span>
                      ))}
                      {blocks.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          title={`Avariat ${dot(hhmm(b.start))} a ${dot(hhmm(b.end))}: ${b.reason}`}
                          onClick={(event) => { event.stopPropagation(); if (canEdit) setEditing({ id: resource.id }) }}
                          className="absolute inset-y-1 z-[2] flex items-end gap-1 overflow-hidden rounded-block border-2 border-critical px-1.5 pb-0.5 text-left text-mini font-semibold text-critical"
                          style={{
                            ...pos(b.start, b.end),
                            background: 'repeating-linear-gradient(135deg, rgba(179,38,30,0.10) 0 6px, rgba(179,38,30,0.22) 6px 12px)',
                          }}
                        >
                          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                          <span className="truncate">Avariat · {b.reason}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="px-4 pt-3 pb-4">
            {editingInfo && editing && (
              <BreakdownForm
                key={`${editingInfo.resource.id}-${editing.from ?? ''}`}
                info={editingInfo}
                initial={editing}
                day={day}
                now={now}
                staffName={staffName}
                canFree={can('appointment:move')}
                onDone={(text) => { setEditing(null); setMessage(text) }}
                onCancel={() => setEditing(null)}
              />
            )}
            <div className="mb-2 flex flex-wrap gap-4 text-mini text-ink-soft">
              <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-block border border-dashed border-brand bg-brand-soft/50" /> Disponible</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-block border-l-4 border-info bg-info-bg" /> Ocupat per una cita</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-block border-2 border-critical bg-critical-bg" /> Avariat / fora de servei</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-block bg-unavailable" /> Sense servei</span>
            </div>
            <p className="text-mini text-ink-soft">
              Feu clic a l’hora d’un equip o sala per canviar-ne la disponibilitat (marcar una avaria). Si ho trieu, les cites afectades
              s’anul·len perquè l’agenda del metge quedi lliure per fer servir un altre recurs o equip.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}

function BreakdownForm({ info, initial, day, now, staffName, canFree, onDone, onCancel }: {
  initial: { from?: string; to?: string }
  info: { resource: Resource; from?: string; to?: string; blocks: AgendaResponse['blocks']; appts: Appointment[]; affected: Appointment[] }
  day: ISODate
  now: string
  staffName: (a: Appointment) => string | undefined
  canFree: boolean
  onDone: (message: string) => void
  onCancel: () => void
}) {
  const { resource } = info
  const down = info.blocks.length > 0
  const nowTime = now.slice(0, 10) === day ? hhmm(now) : '00:00'
  const startDefault = info.from && hhmm(info.from) > nowTime ? hhmm(info.from) : nowTime > '00:00' ? nowTime : '08:00'
  const [from, setFrom] = useState(initial.from ?? startDefault)
  const [to, setTo] = useState(initial.to ?? (info.to ? hhmm(info.to) : '15:00'))
  const [reason, setReason] = useState(`Avaria de ${resource.name}`)
  const [free, setFree] = useState(canFree)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const createBlock = useCreateBlock()
  const cancel = useCancelAppointment()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [])

  const start = `${day}T${from}`
  const end = `${day}T${to}`
  const newAffected = info.appts.filter((a) => overlaps(a.start, a.end, start, end) && a.start > now)
  const freeable = (list: Appointment[]) => list.filter((a) => a.start > now && ['proposed', 'scheduled', 'confirmed'].includes(a.status))

  const release = async (list: Appointment[], why: string) => {
    for (const a of freeable(list)) {
      await cancel.mutateAsync({ appointment_id: a.id, reason: `${why}: s’allibera l’agenda del metge` })
    }
    return freeable(list).length
  }

  const submit = async () => {
    setError(null)
    if (!(from < to)) return setError('L’hora final ha de ser posterior a la inicial.')
    if (!reason.trim()) return setError('Cal escriure el motiu.')
    setBusy(true)
    try {
      await createBlock.mutateAsync({ resource_id: resource.id, start, end, reason: reason.trim() })
      const freed = free ? await release(newAffected, reason.trim()) : 0
      onDone(
        `${resource.name} fora de servei de ${dot(from)} a ${dot(to)}.` +
          (newAffected.length === 0
            ? ' No hi havia cap cita afectada.'
            : free
              ? ` ${freed} cites anul·lades: l’agenda dels metges queda lliure.`
              : ` ${newAffected.length} cites afectades: s’ha obert un imprevist per recol·locar-les.`),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No s’ha pogut desar.')
    } finally {
      setBusy(false)
    }
  }

  const releaseExisting = async () => {
    setBusy(true)
    try {
      const freed = await release(info.affected, info.blocks[0]?.reason ?? `Avaria de ${resource.name}`)
      onDone(`${freed} cites de ${resource.name} anul·lades: l’agenda dels metges queda lliure.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No s’ha pogut anul·lar.')
    } finally {
      setBusy(false)
    }
  }

  const list = (items: Appointment[]) => (
    <ul className="mt-1 space-y-0.5">
      {items.map((a) => (
        <li key={a.id} className="text-small">
          <span className="font-semibold">{dot(hhmm(a.start))}</span> · {patientLabel(a.participant_id)}
          {staffName(a) && <> · metge: {staffName(a)}</>}
        </li>
      ))}
    </ul>
  )

  return (
    <div ref={box} className="mb-3 rounded-control border border-line-strong bg-page p-3">
      <p className="mb-2 text-item font-semibold">{down ? `Avaria de ${resource.name}` : `Marcar avaria de ${resource.name}`}</p>

      {down && info.affected.length > 0 && (
        <div className="mb-3 rounded-control border border-critical bg-critical-bg p-2">
          <p className="text-small font-semibold text-critical">Cites que encara depenen de l’equip avariat:</p>
          {list(info.affected)}
          {canFree && freeable(info.affected).length > 0 && (
            <Button className="mt-2" disabled={busy} onClick={() => void releaseExisting()}>
              Alliberar l’agenda dels metges
            </Button>
          )}
        </div>
      )}

      <p className="mb-2 text-small text-ink-soft">{down ? 'També podeu afegir una altra franja fora de servei:' : 'Franja en què l’equip no es pot fer servir:'}</p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <label className="flex flex-col gap-1 text-mini font-semibold text-ink-soft">
          Des de
          <Input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className="w-28" />
        </label>
        <label className="flex flex-col gap-1 text-mini font-semibold text-ink-soft">
          Fins a
          <Input type="time" value={to} onChange={(e) => setTo(e.target.value)} className="w-28" />
        </label>
        <label className="flex min-w-60 flex-1 flex-col gap-1 text-mini font-semibold text-ink-soft">
          Motiu
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <Button type="submit" disabled={busy}>Marcar fora de servei</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Tancar</Button>
      </form>

      <div className="mt-3">
        <p className="text-small font-semibold">
          {newAffected.length === 0 ? 'Cap cita afectada en aquesta franja.' : `${newAffected.length} ${newAffected.length === 1 ? 'cita afectada' : 'cites afectades'} en aquesta franja:`}
        </p>
        {newAffected.length > 0 && list(newAffected)}
        {newAffected.length > 0 && canFree && (
          <label className="mt-2 flex items-center gap-2 text-small">
            <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} className="size-4 accent-[var(--color-brand-action)]" />
            Anul·lar aquestes cites perquè l’agenda del metge quedi lliure
          </label>
        )}
        {newAffected.length > 0 && !canFree && (
          <p className="mt-1 text-small text-ink-soft">S’obrirà un imprevist perquè coordinació decideixi què fer amb aquestes cites.</p>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-small font-semibold text-critical">{error}</p>}
    </div>
  )
}
