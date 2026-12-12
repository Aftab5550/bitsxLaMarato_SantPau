import type { Appointment, ParticipantSummary, Resource } from '@/api/contract'
import { dayOf, formatDayTime } from '@/lib/dates'
import { lowerFirst, normalize } from '@/lib/text'

export interface SearchResult {
  key: string
  group: 'participants' | 'resources' | 'appointments'
  label: string
  detail: string
  to: string
}

interface SearchData {
  participants: readonly ParticipantSummary[]
  resources: readonly Resource[]
  appointments: readonly Appointment[]
  activityName: (studyId: string, activityId: string) => string
}

const MAX_PER_GROUP = 5

/**
 * Cada paraula escrita ha de començar una paraula del text: "p001 resso" troba la ressonància de P001,
 * i "rm" troba RM 1 però no Infermeria. Els números es busquen a tot arreu: "003" troba P003.
 */
export function searchAll(text: string, data: SearchData): SearchResult[] {
  const words = normalize(text).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const matches = (...fields: string[]) => {
    const haystack = ` ${normalize(fields.join(' '))}`
    return words.every((word) => haystack.includes(/^\d+$/.test(word) ? word : ` ${word}`))
  }

  const participants = data.participants
    .filter((item) => matches(item.id))
    .map((item): SearchResult => ({
      key: `participant-${item.id}`, group: 'participants', label: item.id, detail: '', to: `/participants/${item.id}`,
    }))
  const resources = data.resources
    .filter((item) => matches(item.name, item.id))
    .map((item): SearchResult => ({
      key: `resource-${item.id}`, group: 'resources', label: item.name, detail: item.id, to: '/agenda',
    }))
  const appointments = data.appointments
    .map((item) => ({ item, activity: data.activityName(item.study_id, item.activity_id) }))
    .filter(({ item, activity }) => matches(item.participant_id, activity, item.id))
    .sort((a, b) => a.item.start.localeCompare(b.item.start))
    .map(({ item, activity }): SearchResult => ({
      key: `appointment-${item.id}`,
      group: 'appointments',
      label: `${item.participant_id}, ${lowerFirst(activity)}`,
      detail: formatDayTime(item.start),
      to: `/agenda?dia=${dayOf(item.start)}&cita=${item.id}`,
    }))

  return [participants, resources, appointments].flatMap((group) => group.slice(0, MAX_PER_GROUP))
}
