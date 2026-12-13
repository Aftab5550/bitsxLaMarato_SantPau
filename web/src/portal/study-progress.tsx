import { Check, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { PortalAgenda, StudyStage } from '@/api/portal-contract'
import { formatDayLong } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { usePortalSession } from './api'
import { BigButton } from './components'
import { text } from './text'

/** On és dins de l'assaig. D'entrada, la visita d'abans, la d'ara i la següent. */
export function StudyProgress({ agenda: { stage, stages } }: { agenda: PortalAgenda }) {
  const { kind, participant_id } = usePortalSession()
  const [all, setAll] = useState(false)
  if (stages.length === 0) return null
  const now = stage ? stage.position - 1 : stages.length - 1
  const first = Math.max(0, Math.min(now - 1, stages.length - 3))
  const shown = all ? stages : stages.slice(first, first + 3)
  return (
    <section aria-labelledby="progres" className="mt-10">
      <h2 id="progres" className="text-portal-lead font-semibold">
        {kind === 'participant' ? text.progress.title : text.progress.titleOf(participant_id)}
      </h2>
      <p className="mt-1">{stage ? text.progress.position(stage.position, stage.total) : text.progress.finished}</p>
      <div aria-hidden className="mt-3 flex gap-1">
        {stages.map(({ position, state }) => (
          <span
            key={position}
            className={cn(
              'h-3 flex-1 rounded-full',
              state === 'done' ? 'bg-brand' : state === 'now' ? 'bg-brand-strong' : 'bg-line',
            )}
          />
        ))}
      </div>
      <ol className="mt-4">
        {shown.map((item, index) => (
          <Stage key={item.position} stage={item} last={index === shown.length - 1} />
        ))}
      </ol>
      {stages.length > 3 && (
        <BigButton variant="quiet" className="mt-1" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? text.progress.less : text.progress.all}
        </BigButton>
      )}
    </section>
  )
}

function Stage({ stage: { position, name, date, state }, last }: { stage: StudyStage; last: boolean }) {
  const content = (
    <>
      <span
        className={cn(
          'relative flex size-11 shrink-0 items-center justify-center rounded-full border-2 font-semibold',
          state === 'done' && 'border-brand-action bg-brand-soft text-brand-strong',
          state === 'now' && 'border-brand-strong bg-brand-strong text-white',
          state === 'next' && 'border-line-strong bg-surface text-ink-soft',
        )}
        aria-hidden
      >
        {state === 'done' ? <Check className="size-6" strokeWidth={3} /> : position}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block font-semibold', state === 'now' ? 'text-brand-strong' : 'text-ink-soft')}>
          {text.progress.state[state]}
        </span>
        <span className="block text-portal-lead font-semibold">{text.progress.name(name)}</span>
        <span className="block text-ink-soft">{date ? upperFirst(formatDayLong(date)) : text.progress.noDate}</span>
      </span>
    </>
  )
  const row = 'flex items-center gap-4 py-2'
  return (
    <li className="relative" aria-current={state === 'now' ? 'step' : undefined}>
      {!last && <span aria-hidden className="absolute top-1/2 left-[1.3125rem] h-full w-0.5 bg-line-strong" />}
      {date ? (
        <Link to={`/pacient/visites/${date}`} className={row}>
          {content}
          <ChevronRight className="size-6 shrink-0 text-ink-soft" aria-hidden />
        </Link>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  )
}
