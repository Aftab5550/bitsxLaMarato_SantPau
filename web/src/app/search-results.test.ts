import { expect, it } from 'vitest'
import type { Resource } from '@/api/contract'
import { searchAll } from './search-results'

const resource = (id: string, name: string): Resource => ({ id, name, group: '', building: 'A', kind: 'staff' })
const search = (text: string) =>
  searchAll(text, {
    participants: [],
    resources: [resource('INF01', 'Infermeria 1'), resource('RM01', 'RM 1'), resource('RM_SALA', 'Sala RM')],
    appointments: [],
    activityName: () => '',
  }).map((item) => item.label)

it('busca pel començament de paraula', () => {
  expect(search('rm')).toEqual(['RM 1', 'Sala RM'])
  expect(search('INFER 1')).toEqual(['Infermeria 1'])
  expect(search('  ')).toEqual([])
})
