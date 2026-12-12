import type { SectionAvailability } from '@/api/contract'
import { useIncidents } from '@/api/incidents'
import { useCan, useSession } from '@/app/session'
import { StatusTag } from '@/components/status-tag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ReminderAction } from '@/features/incidents/incident-row'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayMonth, formatMonth, formatTime, nextMonth } from '@/lib/dates'
import { BlockDialog, type ClosedSlot } from './block-dialog'

const text = ca.capacity

interface SectionsTableProps {
  sections: readonly SectionAvailability[]
  onClosed: (closed: ClosedSlot) => void
}

export function SectionsTable({ sections, onClosed }: SectionsTableProps) {
  const { now } = useSession()
  const can = useCan()
  const incidents = useIncidents()
  const updated = (at: string) =>
    dayOf(at) === dayOf(now) ? text.updatedToday(formatTime(at)) : formatDayMonth(at)
  return (
    <Table aria-label={text.sections} className="[&_td]:h-9.25">
      <TableHeader>
        <TableRow>
          <TableHead>{text.columns.name}</TableHead>
          <TableHead>{text.columns.updated}</TableHead>
          <TableHead>{text.calendarOf(formatMonth(nextMonth(now)))}</TableHead>
          <TableHead>
            <span className="sr-only">{text.columns.actions}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sections.map((section) => {
          const missing = incidents.data?.find((item) => item.id === section.incident_id)
          return (
            <TableRow key={section.group}>
              <TableCell className="text-item whitespace-nowrap">{section.name}</TableCell>
              <TableCell className="text-small whitespace-nowrap">{updated(section.updated_at)}</TableCell>
              <TableCell>
                <StatusTag tone={section.next_month === 'ok' ? 'confirmed' : 'preventive'}>
                  {text.calendar[section.next_month]}
                </StatusTag>
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  {missing && can('incident:remind') && <ReminderAction incident={missing} variant="quiet" className="px-2 text-small font-semibold" />}
                  {section.can_edit && <BlockDialog section={section} onClosed={onClosed} />}
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
