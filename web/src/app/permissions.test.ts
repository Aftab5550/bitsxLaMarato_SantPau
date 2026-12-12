import { describe, expect, it } from 'vitest'
import { can, type Action } from './permissions'

const user = (role: Parameters<typeof can>[0]['role'], groups: string[] = []) => ({ role, groups })
const coordinacio = user('coordinacio')
const respNps = user('responsable_seccio', ['NPS', 'SALA_NPS'])
const professional = user('professional')
const direccio = user('direccio')

const WRITE: Action[] = [
  'incident:decide', 'incident:remind', 'appointment:move', 'availability:edit', 'participant:review',
  'visit:validate', 'study:import', 'messages:answer',
]

describe('permisos per rol', () => {
  it('només coordinació decideix, mou cites i importa estudis', () => {
    for (const action of ['incident:decide', 'appointment:move', 'study:import'] as const) {
      expect(can(coordinacio, action)).toBe(true)
      for (const other of [respNps, professional, direccio]) expect(can(other, action)).toBe(false)
    }
  })

  it('el responsable només edita els recursos dels seus grups', () => {
    expect(can(respNps, 'availability:edit')).toBe(true)
    expect(can(respNps, 'availability:edit', { group: 'NPS' })).toBe(true)
    expect(can(respNps, 'availability:edit', { group: 'SALA_NPS' })).toBe(true)
    expect(can(respNps, 'availability:edit', { group: 'RM' })).toBe(false)
    expect(can(coordinacio, 'availability:edit', { group: 'RM' })).toBe(true)
  })

  it('el professional veu el seu dia, l’agenda i els participants', () => {
    expect(can(professional, 'view:my_day')).toBe(true)
    expect(can(professional, 'view:agenda')).toBe(true)
    expect(can(professional, 'view:participants')).toBe(true)
    expect(can(professional, 'view:control')).toBe(false)
    expect(can(professional, 'view:incidents')).toBe(false)
    expect(can(professional, 'visit:validate')).toBe(true)
  })

  it('el diari i les consultes els contesten coordinació i els professionals, i la secció no els veu', () => {
    for (const user of [coordinacio, professional]) {
      expect(can(user, 'messages:view')).toBe(true)
      expect(can(user, 'messages:answer')).toBe(true)
    }
    expect(can(direccio, 'messages:view')).toBe(true)
    expect(can(respNps, 'messages:view')).toBe(false)
    expect(can(respNps, 'messages:answer')).toBe(false)
  })

  it('direcció només llegeix', () => {
    expect(can(direccio, 'view:audit')).toBe(true)
    for (const action of WRITE) expect(can(direccio, action)).toBe(false)
  })
})
