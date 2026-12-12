import type { SoAMark, Study } from '@/api/contract'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'

const text = ca.studies
/** −28, amb el signe menys i no un guionet */
const day = (value: number) => String(value).replace('-', '−')

function Mark({ mark }: { mark: 'X' | 'O' }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-3 rounded-full border-2 border-brand-action', mark === 'X' && 'bg-brand-action')}
    />
  )
}

export function SoaLegend({ study }: { study: Study }) {
  const hasOptional = Object.values(study.soa).some((marks) => Object.values(marks).includes('O'))
  return (
    <p className="flex gap-5 text-small text-ink-soft">
      <span className="flex items-center gap-1.5">
        <Mark mark="X" /> {text.marks.X}
      </span>
      {hasOptional && (
        <span className="flex items-center gap-1.5">
          <Mark mark="O" /> {text.optional}
        </span>
      )}
    </p>
  )
}

/** Quines proves es fan a cada visita. */
export function SoaTable({ study, label }: { study: Study; label: string }) {
  const visits = [...study.visits].sort((a, b) => a.order - b.order)
  return (
    <Table aria-label={label} className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-55 pb-1.5 align-bottom">{text.activity}</TableHead>
          {visits.map((visit, index) => (
            <TableHead key={visit.id} className="pr-0 pb-1.5 text-center align-bottom">
              <span className="block text-ink">{text.visit(visit.name)}</span>
              <span className="block">{text.days(day(visit.day_min), day(visit.day_max), index === 0)}</span>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {study.activities.map((activity) => (
          <TableRow key={activity.id}>
            <th scope="row" className="h-8.5 pr-4 font-normal short:h-7">
              {activity.short_name}
            </th>
            {visits.map((visit) => {
              const mark: SoAMark = study.soa[activity.id]?.[visit.id] ?? '-'
              return (
                <TableCell key={visit.id} className="relative h-8.5 pr-0 text-center short:h-7">
                  {mark !== '-' && <Mark mark={mark} />}
                  <span className="sr-only">{text.marks[mark]}</span>
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
