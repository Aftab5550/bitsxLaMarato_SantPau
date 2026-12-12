import { expect, it } from 'vitest'
import type { Incident } from '@/api/contract'
import incidents from '@/mocks/data/incidents.json'
import { checksState, compareAlternatives } from './metrics'

const { alternatives } = (incidents as unknown as Incident[])[0]!

it('compara només les mètriques que difereixen', () => {
  expect(compareAlternatives(alternatives, 'Ressonància')).toEqual({
    rows: [
      { label: 'Cites que canvien de dia', values: ['1, P004', '1, P003', '2, P001 i P004'] },
      { label: 'Última ressonància feta', values: ['9 de febrer', '4 de febrer', '9 de febrer'] },
      { label: 'Espera afegida', values: ['65 min', '95 min', '65 min'] },
      { label: 'Temps d’avís mínim', values: ['20 hores', '20 hores', '25 hores'] },
    ],
    same: ['3 cites mogudes', '1 de confirmada', '1 dia presencial més', 'cap altre participant afectat'],
  })
})

it('amb una sola alternativa mostra totes les mètriques', () => {
  const { rows, same } = compareAlternatives(alternatives.slice(0, 1), null)
  expect(rows).toHaveLength(8)
  expect(same).toEqual([])
})

it('no dona per comprovada una alternativa sense validar', () => {
  expect(checksState(alternatives[0]!)).toEqual({ kind: 'ok', first: 'R01', last: 'R12' })
  expect(checksState({ checks: [], validated: true })).toEqual({ kind: 'pending' })
  expect(checksState({ ...alternatives[0]!, validated: false })).toEqual({ kind: 'pending' })
  expect(checksState({ checks: [{ rule: 'R07', ok: false, message: null }], validated: true })).toEqual({
    kind: 'failed',
    rules: ['R07'],
  })
})
