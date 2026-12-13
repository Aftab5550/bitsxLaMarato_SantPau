import type { Alternative, AlternativeMetrics } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { formatDayMonth } from '@/lib/dates'
import { formatList } from '@/lib/text'

const { metric: labels, same: phrases, minutes, hours, none } = ca.incident
const people = (list: readonly string[]) => (list.length === 0 ? none : `${list.length}, ${formatList(list)}`)

interface Metric {
  label: string
  /** Valor dins la targeta */
  value: (metrics: AlternativeMetrics) => string
  /** El mateix valor, com a part de la frase "Igual en totes" */
  phrase: (metrics: AlternativeMetrics) => string
  /** Les alternatives preparades no porten totes les mètriques del motor. */
  known?: (metrics: AlternativeMetrics) => boolean
}

const peakUse = ({ peak_use }: AlternativeMetrics) =>
  peak_use ? `${peak_use.resource}, ${peak_use.percent} % el ${formatDayMonth(peak_use.date)}` : none

const metricsFor = (activity: string | null): Metric[] => [
  {
    label: labels.dayChanges,
    value: (m) => people(m.day_changes),
    phrase: (m) => phrases.dayChanges(m.day_changes),
  },
  {
    label: labels.lastActivity(activity),
    value: (m) => formatDayMonth(m.last_activity_date),
    phrase: (m) => phrases.lastActivity(formatDayMonth(m.last_activity_date)),
  },
  {
    label: labels.addedWait,
    value: (m) => minutes(m.added_wait_min),
    phrase: (m) => phrases.addedWait(m.added_wait_min),
  },
  {
    label: labels.minNotice,
    value: (m) => hours(m.min_notice_hours),
    phrase: (m) => phrases.minNotice(m.min_notice_hours),
  },
  {
    label: labels.moved,
    value: (m) => String(m.appointments_moved),
    phrase: (m) => phrases.moved(m.appointments_moved),
  },
  {
    label: labels.confirmedMoved,
    value: (m) => String(m.confirmed_moved),
    phrase: (m) => phrases.confirmedMoved(m.confirmed_moved),
  },
  {
    label: labels.extraDays,
    value: (m) => String(m.extra_presential_days),
    phrase: (m) => phrases.extraDays(m.extra_presential_days),
  },
  {
    label: labels.others,
    value: (m) => people(m.other_participants_affected),
    phrase: (m) => phrases.others(m.other_participants_affected),
  },
  {
    label: labels.buildings,
    value: (m) => String(m.extra_building_changes),
    phrase: (m) => phrases.buildings(m.extra_building_changes ?? 0),
    known: (m) => m.extra_building_changes !== undefined,
  },
  {
    label: labels.peakUse,
    value: peakUse,
    phrase: (m) => phrases.peakUse(peakUse(m)),
    known: (m) => Boolean(m.peak_use),
  },
]

export interface Comparison {
  /** Una fila per mètrica que difereix, amb un valor per alternativa, en el mateix ordre */
  rows: { label: string; values: string[] }[]
  /** Frases de les mètriques iguals en totes */
  same: string[]
}

/** Només es compara el que canvia. Amb una sola alternativa no hi ha res a comparar: es mostra tot. */
export function compareAlternatives(alternatives: readonly Alternative[], activity: string | null): Comparison {
  const rows: Comparison['rows'] = []
  const same: string[] = []
  for (const metric of metricsFor(activity)) {
    if (metric.known && !alternatives.every((item) => metric.known!(item.metrics))) continue
    const values = alternatives.map((item) => metric.value(item.metrics))
    if (alternatives.length === 1 || new Set(values).size > 1) rows.push({ label: metric.label, values })
    else if (alternatives[0]) same.push(metric.phrase(alternatives[0].metrics))
  }
  return { rows, same }
}

export type ChecksState =
  | { kind: 'ok'; first: string; last: string }
  | { kind: 'failed'; rules: string[] }
  | { kind: 'pending' }

/** Resum del que diu el validador. La web no comprova cap regla. */
export function checksState({ checks, validated }: Pick<Alternative, 'checks' | 'validated'>): ChecksState {
  const failed = checks.filter((item) => !item.ok).map((item) => item.rule)
  if (failed.length > 0) return { kind: 'failed', rules: failed }
  const rules = checks.map((item) => item.rule).sort()
  if (!validated || rules.length === 0) return { kind: 'pending' }
  return { kind: 'ok', first: rules[0]!, last: rules.at(-1)! }
}
