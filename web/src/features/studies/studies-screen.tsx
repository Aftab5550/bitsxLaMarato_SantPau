import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import type { Study, StudyStatus, StudySummary } from '@/api/contract'
import { useParticipants } from '@/api/participants'
import { useStudies, useStudy } from '@/api/studies'
import { useCan } from '@/app/session'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { DataTable, type Column } from '@/components/data-table'
import { Screen, ScreenTitle } from '@/components/screen'
import { ScrollTable } from '@/components/scroll-table'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { formatMonthSpan } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { SoaLegend, SoaTable } from './soa-table'

const text = ca.studies
const STATUS_TONE: Record<StudyStatus, Tone> = {
  active: 'confirmed', to_review: 'pending', draft: 'neutral', archived: 'neutral',
}
const COLUMN_CLASS = { version: 'w-27.5', participants: 'w-37.5', period: 'w-70', status: 'w-75' }
const isPending = (study: StudySummary) => study.status === 'to_review' || study.status === 'draft'

export function StudiesScreen() {
  const can = useCan()
  const studies = useStudies()
  const participants = useParticipants()
  const [params, setParams] = useSearchParams()
  // El missatge arriba de la importació, amb la navegació. S'esborra de l'historial perquè no torni en recarregar.
  const location = useLocation() as { search: string; state: { message?: string } | null }
  const navigate = useNavigate()
  const [message] = useState(location.state?.message)
  useEffect(() => {
    if (location.state) void navigate({ search: location.search }, { replace: true, state: null })
  }, [location, navigate])
  const selected = studies.data?.find((study) => study.id === params.get('estudi')) ?? studies.data?.[0]

  const participantsText = (study: StudySummary) => {
    const enrolled = participants.data?.filter((item) => item.study_id === study.id)
    if (isPending(study) || enrolled?.length === 0) return text.planned(study.participants)
    const phases = new Set(enrolled?.map((item) => item.phase))
    const [only] = phases
    return text.participants(study.participants, phases.size === 1 && only ? text.phase[only] : undefined)
  }

  const columns: Column<StudySummary>[] = [
    {
      id: 'name',
      header: text.columns.name,
      cell: ({ row: { original } }) => (
        <button
          type="button"
          aria-pressed={original.id === selected?.id}
          onClick={() => setParams({ estudi: original.id }, { replace: true })}
          className={cn(
            'rounded-block text-left text-item hover:underline',
            original.id === selected?.id && 'text-brand-action',
          )}
        >
          {original.example ? text.example(original.name) : original.name}
        </button>
      ),
    },
    { id: 'version', header: text.columns.version, cell: ({ row }) => row.original.version },
    { id: 'participants', header: text.columns.participants, cell: ({ row }) => participantsText(row.original) },
    {
      id: 'period',
      header: text.columns.period,
      cell: ({ row: { original: { period } } }) =>
        period ? formatMonthSpan(period.from, period.to) : <span className="text-ink-soft">{text.noPeriod}</span>,
    },
    {
      id: 'status',
      header: text.columns.status,
      cell: ({ row: { original } }) => (
        <div className="flex items-center justify-between gap-2">
          <StatusTag tone={STATUS_TONE[original.status]}>{text.status[original.status]}</StatusTag>
          {isPending(original) && can('study:import') && (
            <Button asChild variant="quiet" className="px-2 text-small font-semibold">
              <Link
                to={`/estudis/importar?estudi=${encodeURIComponent(original.id)}`}
                aria-label={text.continueLabel(original.name)}
              >
                {text.continue}
              </Link>
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <Screen name={text.title} fit>
      <ScreenTitle
        className="mb-3"
        actions={
          can('study:import') && (
            <Button asChild>
              <Link to="/estudis/importar">{text.import}</Link>
            </Button>
          )
        }
      >
        {text.title}
      </ScreenTitle>
      <div role="status">
        {message && (
          <p className="mb-3 rounded-control bg-brand-soft px-3.5 py-2.5 text-item text-brand-strong">{message}</p>
        )}
      </div>
      <QueryView
        query={studies}
        loading={<LoadingState rows={3} />}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title={text.empty} />}
      >
        {(list) => (
          <>
            {/* Si no hi cap tot, primer es redueix la llista i després la taula de proves. */}
            <ScrollTable className="min-h-32 shrink-[999]">
              <DataTable
                label={text.title}
                columns={columns}
                data={list}
                getRowId={(study) => study.id}
                columnClass={COLUMN_CLASS}
              />
            </ScrollTable>
            {selected && <StudyActivities summary={selected} />}
          </>
        )}
      </QueryView>
    </Screen>
  )
}

function StudyActivities({ summary }: { summary: StudySummary }) {
  const query = useStudy(summary.id)
  const title = text.activities(summary.name)
  return (
    <section className="mt-7 flex min-h-60 flex-col short:mt-4">
      <div className="mb-2 flex shrink-0 short:mb-1 items-center justify-between gap-6">
        <h2 className="text-section">{title}</h2>
        {query.data && <SoaLegend study={query.data} />}
      </div>
      <QueryView query={query} loading={<LoadingState rows={8} />}>
        {(study) => (
          <>
            <ScrollTable>
              <SoaTable study={study} label={title} />
            </ScrollTable>
            <p className="mt-3 shrink-0 short:mt-2 text-small text-ink-soft">
              {text.footnote} {rulesText(study)}
            </p>
          </>
        )}
      </QueryView>
    </section>
  )
}

/** Només els estudis actius tenen agenda on comprovar-les. */
function rulesText(study: Study) {
  const hard = study.rules.filter((rule) => rule.type === 'HARD')
  const [first, last] = [hard[0], hard.at(-1)]
  return study.status === 'active' && first && last ? text.rules(hard.length, first.id, last.id) : null
}
