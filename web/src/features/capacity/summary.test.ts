import { expect, it } from 'vitest'
import type { CapacityResponse } from '@/api/contract'
import capacity from '@/mocks/data/capacity.json'
import { capacitySummary, mainActivity } from './summary'

const { resources, risks } = capacity as CapacityResponse
const name = (id: string) => ({ A06: 'PET amiloide', A07: 'PET tau' })[id] ?? id
const NOW = '2027-02-01T12:10'

it('resumeix el recurs sense forats', () => {
  expect(capacitySummary(resources, risks, NOW, name)).toEqual({
    title: 'La PET no té cap forat lliure fins al 3 de març',
    detail: 'Els 14 forats de febrer estan ocupats: 10 de PET amiloide i 4 de PET tau. Cada casella és una prova sencera.',
  })
})

it('sense data exacta parla de la setmana, i si hi ha forats ho diu', () => {
  expect(capacitySummary(resources, [], NOW, name).title).toBe(
    'La PET no té cap forat lliure fins a la setmana de l’1 de març',
  )
  expect(capacitySummary(resources.slice(1), [], NOW, name).title).toBe('Hi ha forats lliures de PET i de ressonància')
})

it('la prova principal no cal anomenar-la', () => {
  expect(mainActivity(resources[0]!)).toBe('A06')
})
