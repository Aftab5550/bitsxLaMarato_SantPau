/**
 * Tradueix les opcions del motor (`/engine/replan`) al contracte d'alternatives de la web,
 * amb les mètriques reals i textos en català.
 */
import type {
  AgendaResponse,
  Alternative,
  AlternativeMetrics,
  Appointment,
  AppointmentChange,
  ISODate,
  ISODateTime,
  RuleCheck,
} from '@/api/contract'
import {
  addMinutes,
  dayOf,
  daysBetween,
  formatDayLong,
  formatDayMonth,
  formatTimeRange,
  minutesBetween,
} from '@/lib/dates'
import { formatList, upperFirst } from '@/lib/text'
import type { ReplanOption } from '../../server/planner'

const PRIORITIES: readonly Alternative['priority'][] = [
  'earliest',
  'fewer_changes',
  'more_notice',
  'fewer_days',
]

function keyOf(item: Pick<Appointment, 'participant_id' | 'visit_id' | 'activity_id'>): string {
  return `${item.participant_id}:${item.visit_id}:${item.activity_id}`
}

function formatDuration(minutes: number): string {
  const total = Math.abs(Math.round(minutes))
  const hours = Math.floor(total / 60)
  const mins = total % 60
  if (hours === 0) return `${mins} min`
  if (mins === 0) return hours === 1 ? 'una hora' : `${hours} h`
  return `${hours} h ${mins} min`
}

function describeEffect(change: Omit<AppointmentChange, 'effect'>): string {
  const beforeDay = dayOf(change.before.start)
  const afterDay = dayOf(change.after.start)
  let base: string

  if (beforeDay === afterDay) {
    const diff = minutesBetween(change.before.start, change.after.start)
    if (diff === 0) {
      base = 'Mateix dia i hora, canvi de recurs.'
    } else if (diff < 0) {
      base = `Mateix dia, ${formatDuration(-diff)} abans.`
    } else {
      base = `Mateix dia, ${formatDuration(diff)} més tard.`
    }
  } else {
    const diffDays = daysBetween(beforeDay, afterDay)
    if (diffDays > 0) {
      base = diffDays === 1 ? '1 dia més tard.' : `${diffDays} dies més tard.`
    } else {
      const absDays = -diffDays
      base = absDays === 1 ? '1 dia abans.' : `${absDays} dies abans.`
    }
  }

  return change.was_confirmed ? `${base} La cita estava confirmada.` : base
}

function totalWaitMinutes(items: readonly Pick<Appointment, 'start' | 'end'>[]): number {
  const byDay = new Map<ISODate, Pick<Appointment, 'start' | 'end'>[]>()
  for (const item of items) {
    const day = dayOf(item.start)
    const list = byDay.get(day)
    if (list) list.push(item)
    else byDay.set(day, [item])
  }

  let wait = 0
  for (const list of byDay.values()) {
    if (list.length < 2) continue
    list.sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < list.length; i += 1) {
      const gap = minutesBetween(list[i - 1]!.end, list[i]!.start)
      if (gap > 0) wait += gap
    }
  }
  return wait
}

/** Franges obertes, bloquejos i recursos de l'agenda: amb això es compta l'ús i els canvis d'edifici. */
export type World = Pick<AgendaResponse, 'resources' | 'slots' | 'blocks'>
type Placed = Pick<Appointment, 'start' | 'end' | 'resource_ids'>

/** Vegades que una persona canvia d'edifici dins del mateix dia. */
function buildingChanges(items: readonly Placed[], world: World): number {
  const buildingOf = (item: Placed) => world.resources.find(({ id }) => item.resource_ids.includes(id))?.building
  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start))
  return sorted.filter((item, index) => {
    const previous = sorted[index - 1]
    return previous && dayOf(previous.start) === dayOf(item.start) && buildingOf(previous) !== buildingOf(item)
  }).length
}

const overlapMinutes = (a: { start: string; end: string }, b: { start: string; end: string }) => {
  const [start, end] = [a.start > b.start ? a.start : b.start, a.end < b.end ? a.end : b.end]
  return start < end ? minutesBetween(start, end) : 0
}

/** Dels professionals i equips de les cites noves, el que queda més ple aquell dia, comptant marges i bloquejos. */
function peakUse(after: readonly Placed[], moved: readonly Placed[], world: World): AlternativeMetrics['peak_use'] {
  const MARGIN_MIN = 10
  let peak: AlternativeMetrics['peak_use'] = null
  for (const { start, resource_ids } of moved) {
    const date = dayOf(start)
    for (const resource of world.resources) {
      if (resource.kind === 'space' || !resource_ids.includes(resource.id)) continue
      const open = world.slots.filter((slot) => slot.resource_id === resource.id && dayOf(slot.start) === date)
      const closed = world.blocks.filter((block) => block.resource_id === resource.id)
      const total = open.reduce(
        (sum, slot) =>
          sum + minutesBetween(slot.start, slot.end) - closed.reduce((lost, block) => lost + overlapMinutes(slot, block), 0),
        0,
      )
      const own = after.filter((item) => item.resource_ids.includes(resource.id) && dayOf(item.start) === date)
      const used = own.reduce(
        (sum, item) =>
          sum + open.reduce((part, slot) => part + overlapMinutes(slot, { start: item.start, end: addMinutes(item.end, MARGIN_MIN) }), 0),
        0,
      )
      const percent = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 100
      if (!peak || percent > peak.percent) peak = { resource: resource.name, date, percent }
    }
  }
  return peak
}

function summarizeOption(changes: readonly AppointmentChange[], metrics: AlternativeMetrics): string {
  if (changes.length === 0) return 'Sense canvis a l’agenda'

  const participants = [...new Set(changes.map((item) => item.participant_id))].sort()
  if (participants.length === 1) {
    const afterDays = [...new Set(changes.map((item) => dayOf(item.after.start)))].sort()
    if (afterDays.length === 1) {
      const firstStart = changes.reduce((min, item) => (item.after.start < min ? item.after.start : min), changes[0]!.after.start)
      const lastEnd = changes.reduce((max, item) => (item.after.end > max ? item.after.end : max), changes[0]!.after.end)
      return `${upperFirst(formatDayLong(afterDays[0]!))}, de ${formatTimeRange(firstStart, lastEnd)}`
    }
    return `${participants[0]}: ${formatList(afterDays.map(formatDayLong))}`
  }

  const changedDaySet = new Set(metrics.day_changes)
  const sameDay = participants.filter((pid) => !changedDaySet.has(pid))
  if (sameDay.length > 0 && sameDay.length < participants.length) {
    return `Manté ${formatList(sameDay)} el mateix dia`
  }
  if (sameDay.length === participants.length) {
    return `Manté ${formatList(sameDay)} el mateix dia`
  }
  return `Reubica les cites fins al ${formatDayMonth(metrics.last_activity_date)}`
}

export interface ToAlternativeOptions {
  id?: string
  priority?: Alternative['priority']
  initialParticipants?: readonly string[]
  world?: World
}

export function toAlternative(
  option: ReplanOption,
  appointments: readonly Appointment[],
  now: ISODateTime,
  extra: ToAlternativeOptions = {},
): Alternative {
  const byKey = new Map(appointments.map((item) => [keyOf(item), item]))

  const changes: AppointmentChange[] = option.changes.map((planned) => {
    const original = byKey.get(keyOf(planned))
    const before = original
      ? { start: original.start, end: original.end, resource_ids: [...original.resource_ids] }
      : { start: planned.start, end: planned.end, resource_ids: [...planned.resource_ids] }
    const after = { start: planned.start, end: planned.end, resource_ids: [...planned.resource_ids] }
    const was_confirmed = original
      ? original.status === 'confirmed' || Boolean(original.participant_confirmed)
      : false
    const draft = {
      participant_id: planned.participant_id,
      activity_id: planned.activity_id,
      visit_id: planned.visit_id,
      before,
      after,
      was_confirmed,
    }
    return { ...draft, effect: describeEffect(draft) }
  })

  const affectedParticipants = [...new Set(changes.map((item) => item.participant_id))].sort()
  const day_changes = [
    ...new Set(
      changes
        .filter((item) => dayOf(item.before.start) !== dayOf(item.after.start))
        .map((item) => item.participant_id),
    ),
  ].sort()

  const last_activity_date =
    changes.length > 0
      ? changes.reduce((max, item) => {
          const d = dayOf(item.after.end)
          return d > max ? d : max
        }, dayOf(changes[0]!.after.end))
      : dayOf(now)

  const min_notice_hours =
    changes.length > 0
      ? Math.max(
          0,
          Math.floor(
            Math.min(...changes.map((item) => minutesBetween(now, item.after.start))) / 60,
          ),
        )
      : 0

  const plannedByKey = new Map(option.changes.map((item) => [keyOf(item), item]))
  let waitBefore = 0
  let waitAfter = 0
  let extra_presential_days = 0
  let extra_building_changes = 0

  for (const pid of affectedParticipants) {
    const liveBefore = appointments.filter((item) => item.participant_id === pid && item.status !== 'cancelled')
    const liveAfter = liveBefore.map((item) => {
      const replacement = plannedByKey.get(keyOf(item))
      const { start, end, resource_ids } = replacement ?? item
      return { start, end, resource_ids }
    })

    waitBefore += totalWaitMinutes(liveBefore)
    waitAfter += totalWaitMinutes(liveAfter)

    const daysBefore = new Set(liveBefore.map((item) => dayOf(item.start)))
    const daysAfter = new Set(liveAfter.map((item) => dayOf(item.start)))
    extra_presential_days += Math.max(0, daysAfter.size - daysBefore.size)
    if (extra.world) {
      extra_building_changes += buildingChanges(liveAfter, extra.world) - buildingChanges(liveBefore, extra.world)
    }
  }

  const initialSet = extra.initialParticipants ? new Set(extra.initialParticipants) : null
  const other_participants_affected = initialSet
    ? affectedParticipants.filter((pid) => !initialSet.has(pid))
    : []

  const metrics: AlternativeMetrics = {
    appointments_moved: changes.length,
    confirmed_moved: changes.filter((item) => item.was_confirmed).length,
    day_changes,
    last_activity_date,
    added_wait_min: Math.max(0, Math.round(waitAfter - waitBefore)),
    min_notice_hours,
    extra_presential_days,
    other_participants_affected,
  }
  if (extra.world) {
    const after = appointments
      .filter((item) => item.status !== 'cancelled')
      .map((item) => plannedByKey.get(keyOf(item)) ?? item)
    metrics.extra_building_changes = Math.max(0, extra_building_changes)
    metrics.peak_use = peakUse(after, option.changes, extra.world)
  }

  const checks: RuleCheck[] = option.checks.map((item) => ({
    rule: item.rule,
    ok: item.ok,
    message: null,
  }))

  return {
    id: extra.id ?? 'ALT-A',
    priority: extra.priority ?? 'fewer_changes',
    summary: summarizeOption(changes, metrics),
    metrics,
    changes,
    checks,
    validated: checks.length > 0 && checks.every((item) => item.ok),
  }
}

/** Converteix totes les opcions del motor assignant prioritats diferents a cadascuna. */
export function toAlternatives(
  options: readonly ReplanOption[],
  appointments: readonly Appointment[],
  now: ISODateTime,
  initialParticipants?: readonly string[],
  world?: World,
): Alternative[] {
  const built = options.map((option, index) =>
    toAlternative(option, appointments, now, {
      id: `ALT-${String.fromCharCode(65 + index)}`,
      initialParticipants,
      world,
    }),
  )

  const unassigned = new Set(built.map((_, index) => index))
  const pickBest = (compare: (a: Alternative, b: Alternative) => number): number | null => {
    let best: number | null = null
    for (const index of unassigned) {
      if (best === null || compare(built[index]!, built[best]!) < 0) best = index
    }
    if (best !== null) unassigned.delete(best)
    return best
  }

  const firstStart = (alt: Alternative) =>
    alt.changes.reduce((min, item) => (item.after.start < min ? item.after.start : min), alt.changes[0]?.after.start ?? '')

  // 1. earliest: la que acaba abans
  const earliestIdx = pickBest(
    (a, b) =>
      a.metrics.last_activity_date.localeCompare(b.metrics.last_activity_date) ||
      firstStart(a).localeCompare(firstStart(b)),
  )
  if (earliestIdx !== null) built[earliestIdx]!.priority = 'earliest'

  // 2. fewer_changes: la que mou menys participants de dia (i menys cites)
  const fewerIdx = pickBest(
    (a, b) =>
      a.metrics.day_changes.length - b.metrics.day_changes.length ||
      a.metrics.appointments_moved - b.metrics.appointments_moved ||
      a.metrics.extra_presential_days - b.metrics.extra_presential_days,
  )
  if (fewerIdx !== null) built[fewerIdx]!.priority = 'fewer_changes'

  // 3. more_notice: la que avisa amb més temps
  const noticeIdx = pickBest(
    (a, b) =>
      b.metrics.min_notice_hours - a.metrics.min_notice_hours ||
      b.metrics.last_activity_date.localeCompare(a.metrics.last_activity_date),
  )
  if (noticeIdx !== null) built[noticeIdx]!.priority = 'more_notice'

  // 4+. Qualsevol opció extra rep una prioritat lliure (fewer_days)
  let fallbackPos = 3
  for (const index of unassigned) {
    built[index]!.priority = PRIORITIES[fallbackPos % PRIORITIES.length]!
    fallbackPos += 1
  }

  return built
}
