import type { CapacityResource, CapacityRisk, CapacityWeek, ISODateTime } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { formatDayMonth, formatMonth } from '@/lib/dates'

const text = ca.capacity

export const isFull = (week: CapacityWeek) => week.used.length >= week.total_slots

/** "PET 1" → "PET" */
export const equipmentName = (name: string) => name.replace(/ \d+$/, '')

/** Prova més habitual del recurs. Les altres s'han d'anomenar: "P003 tau". */
export function mainActivity(resource: CapacityResource): string | undefined {
  const counts = new Map<string, number>()
  for (const { activity_id } of resource.weeks.flatMap((week) => week.used)) {
    counts.set(activity_id, (counts.get(activity_id) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Títol i explicació a partir del primer recurs que ja no té forats aquesta setmana. */
export function capacitySummary(
  resources: readonly CapacityResource[],
  risks: readonly CapacityRisk[],
  now: ISODateTime,
  activityName: (activityId: string) => string,
): { title: string; detail: string } {
  const resource = resources.find(({ weeks }) => weeks[0] && isFull(weeks[0]))
  if (!resource) return { title: text.notFull, detail: text.explain }

  // El dia exacte el diu l'API. Si no el diu, només se sap la setmana.
  const day = risks.find((risk) => risk.resource_id === resource.resource_id)?.next_free_date
  const week = resource.weeks.find((item) => !isFull(item))
  const until = day ? text.untilDay(formatDayMonth(day)) : week ? text.untilWeek(formatDayMonth(week.week_start)) : null
  const title = text.full(equipmentName(resource.name), until)

  const month = resource.weeks.filter((item) => item.week_start.startsWith(now.slice(0, 7)))
  if (!month.every(isFull)) return { title, detail: text.explain }
  const used = month.flatMap((item) => item.used)
  const parts = [...new Set(used.map((item) => item.activity_id))]
    .sort()
    .map((id) => text.monthPart(used.filter((item) => item.activity_id === id).length, activityName(id)))
  return { title, detail: `${text.monthFull(used.length, formatMonth(now), parts)} ${text.explain}` }
}
