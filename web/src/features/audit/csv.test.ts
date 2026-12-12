import { expect, it } from 'vitest'
import type { AuditEntry } from '@/api/contract'
import { affectsText } from './affects'
import { auditToCsv } from './csv'

const entry: AuditEntry = {
  id: 'LOG-1', at: '2027-02-01T09:05', actor: 'Coordinació', actor_kind: 'person', action: 'alternative_approved',
  title: 'Alternativa aprovada', detail: 'RM 1; avaria', affects: ['P001', 'AP002', 'P003-S-A05'],
  before: 'Dt. 2\nDj. 4', after: null, reason: '=SUM(A1) "urgent"', impact: null, validation: 'approved',
  incident_id: 'INC-E01',
}

it('llista participants i compta cites', () => {
  expect(affectsText(entry.affects, new Map([['P001', 'P001']]))).toBe('P001, 2 cites')
  expect(affectsText(['NR02'], new Map([['NR02', 'NEURO-RUTA 02']]))).toBe('NEURO-RUTA 02')
})

it('exporta sense fórmules i amb els camps escapats', () => {
  const csv = auditToCsv([entry], (item) => item.affects.join(', '))
  expect(csv.startsWith('﻿Data;Hora;Qui;')).toBe(true)
  expect(csv.slice(csv.indexOf('\r\n') + 2)).toBe(
    '2027-02-01;9.05;Coordinació;Alternativa aprovada;"RM 1; avaria";P001, AP002, P003-S-A05;' +
      '"Dt. 2\nDj. 4";;"\'=SUM(A1) ""urgent""";;Validat\r\n',
  )
})
