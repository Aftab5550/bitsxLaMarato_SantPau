import { patientLabel } from '@/lib/patients'
import { Info } from 'lucide-react'
import { IS_DEMO } from '@/api/demo'
import type { Alternative } from '@/api/contract'
import { ScrollTable } from '@/components/scroll-table'
import { StatusTag } from '@/components/status-tag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ca } from '@/i18n/ca'
import { formatDayShort, formatTimeRange } from '@/lib/dates'
import { formatList } from '@/lib/text'
import { cn } from '@/lib/utils'
import { checksState, compareAlternatives } from './metrics'

const text = ca.incident
// Alçades fixes perquè les etiquetes de l'esquerra quedin a la mateixa línia que els valors.
const HEAD = 'h-19 pt-4 short:h-17 short:pt-3'
const ROW = 'flex h-8 items-center border-t short:h-6.5'

interface ComparisonProps {
  alternatives: readonly Alternative[]
  /** Nom de la prova, si totes les cites mogudes són de la mateixa */
  activity: string | null
  selectedId: string
  onSelect: (id: string) => void
}

export function AlternativeComparison({ alternatives, activity, selectedId, onSelect }: ComparisonProps) {
  const { rows, same } = compareAlternatives(alternatives, activity)
  return (
    <>
      <fieldset className="grid grid-cols-[196px_repeat(3,minmax(0,1fr))] gap-3">
        <legend className="sr-only">{text.compareLabel}</legend>
        {/* Els lectors de pantalla troben cada etiqueta al costat del seu valor, dins la targeta. */}
        <div aria-hidden className="pt-px">
          <p className={cn(HEAD, 'text-small text-ink-soft')}>
            {alternatives.length === 1 ? text.singleHint : text.compareHint}
          </p>
          {rows.map((row) => (
            <p key={row.label} className={cn(ROW, 'text-small font-semibold text-ink-soft')}>
              {row.label}
            </p>
          ))}
        </div>
        {alternatives.map((alternative, index) => {
          const selected = alternative.id === selectedId
          return (
            <label
              key={alternative.id}
              className={cn(
                'relative block cursor-pointer rounded-panel border px-5 pb-3.5 short:pb-1.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-action',
                selected ? 'border-brand-action bg-brand-soft ring-1 ring-brand-action' : 'hover:border-line-strong',
              )}
            >
              <span className={cn(HEAD, 'flex gap-2.5')}>
                <input
                  type="radio"
                  name="alternative"
                  checked={selected}
                  onChange={() => onSelect(alternative.id)}
                  // Invisible i de la mida de la targeta: en clicar-la, el navegador no desplaça la pantalla per buscar-lo.
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 size-4.5 shrink-0 rounded-full bg-surface',
                    selected ? 'border-[5px] border-brand-action' : 'border-2 border-field',
                  )}
                />
                <span>
                  <span className="block text-item">{text.priority[alternative.priority]}</span>
                  <span className="block text-small text-ink-soft">{alternative.summary}</span>
                </span>
              </span>
              {rows.map((row) => (
                <span key={row.label} className={cn(ROW, 'text-item', selected && 'border-brand')}>
                  <span className="sr-only">{row.label}: </span>
                  {row.values[index]}
                </span>
              ))}
            </label>
          )
        })}
      </fieldset>
      {same.length > 0 && (
        <p className="mt-6 flex items-center gap-2 text-small short:mt-3 text-ink-soft">
          <Info className="size-4 shrink-0" aria-hidden />
          {text.sameInAll(same)}
        </p>
      )}
    </>
  )
}

function ChecksTag({ alternative }: { alternative: Alternative }) {
  const state = checksState(alternative)
  if (state.kind === 'ok') return <StatusTag tone="confirmed">{text.checksOk(state.first, state.last)}</StatusTag>
  if (state.kind === 'failed') return <StatusTag tone="critical">{text.checksFailed(formatList(state.rules))}</StatusTag>
  return <StatusTag tone="pending">{text.checksPending}</StatusTag>
}

interface ChangesProps {
  alternative: Alternative
  calculated?: { ms: number } | null
  activityName: (activityId: string) => string
}

export function AlternativeChanges({ alternative, calculated, activityName }: ChangesProps) {
  const title = text.changesWith(text.priority[alternative.priority])
  const when = ({ start, end }: { start: string; end: string }) =>
    `${formatDayShort(start)}, ${formatTimeRange(start, end)}`
  return (
    <section className="mt-6 flex min-h-40 flex-col short:mt-3">
      <div className="mb-3 flex shrink-0 short:mb-1.5 items-center justify-between gap-4">
        <h2 className="text-section">{title}</h2>
        <ChecksTag alternative={alternative} />
      </div>
      <ScrollTable>
        <Table aria-label={title} className="table-fixed [&_td]:h-10.75 short:[&_td]:h-8.5">
          <TableHeader>
            <TableRow>
              <TableHead className="w-50">{text.columns.participant}</TableHead>
              <TableHead className="w-42.5">{text.columns.activity}</TableHead>
              <TableHead className="w-52.5">{text.columns.before}</TableHead>
              <TableHead className="w-52.5">{text.columns.after}</TableHead>
              <TableHead>{text.columns.effect}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {alternative.changes.map((change) => (
              <TableRow key={`${change.participant_id}-${change.visit_id}-${change.activity_id}`}>
                <TableCell className="text-item">{patientLabel(change.participant_id)}</TableCell>
                <TableCell>{activityName(change.activity_id)}</TableCell>
                <TableCell className="text-ink-soft">
                  <s>{when(change.before)}</s>
                </TableCell>
                <TableCell className="text-item text-brand-strong">{when(change.after)}</TableCell>
                <TableCell>{change.effect}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollTable>
      {calculated ? (
        <p className="mt-2 shrink-0 text-small text-ink-soft short:mt-1">{text.calculatedBy(calculated.ms)}</p>
      ) : (
        IS_DEMO && <p className="mt-2 shrink-0 text-small text-ink-soft short:mt-1">{text.exampleChecks}</p>
      )}
    </section>
  )
}
