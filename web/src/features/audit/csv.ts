import type { AuditEntry } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { dayOf, formatTime } from '@/lib/dates'

/** Un motiu que comença per "=" seria una fórmula en obrir-lo amb Excel: s'hi posa un apòstrof davant. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** CSV amb BOM i punt i coma: s'obre bé amb Excel en català i castellà. */
export function auditToCsv(entries: readonly AuditEntry[], affects: (entry: AuditEntry) => string): string {
  const rows = entries.map((entry) => [
    dayOf(entry.at),
    formatTime(entry.at),
    entry.actor,
    entry.title,
    entry.detail,
    affects(entry),
    entry.before ?? '',
    entry.after ?? '',
    entry.reason ?? '',
    entry.impact ?? '',
    ca.audit.validation[entry.validation],
  ])
  return '﻿' + [ca.audit.csv, ...rows].map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n'
}

export function downloadCsv(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
