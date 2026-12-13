import { ArrowLeft, Printer } from 'lucide-react'
import { Link, useParams } from 'react-router'
import type { PortalStep, PortalVisit } from '@/api/portal-contract'
import { Logo } from '@/components/logo'
import { formatDayLong, formatTime } from '@/lib/dates'
import { formatList, lowerFirst, upperFirst } from '@/lib/text'
import { usePortalSession, useTrials, useVisit } from './api'
import { BigButton, PortalQuery } from './components'
import { minutesBetween } from './duration'
import { text } from './text'

/**
 * L'itinerari d'un dia, com un full: sense el menú de dalt.
 * "Imprimir o desar en PDF" obre el diàleg del navegador; al paper només surt el full blanc.
 */
export function ItineraryScreen() {
  const date = useParams().date!
  const visit = useVisit(date)
  return (
    <div className="min-h-dvh bg-page px-4 py-4 print:bg-white print:p-0">
      <title>{`${text.itinerary.title(`Visita ${lowerFirst(text.progress.name(visit.data?.visit_name ?? ''))}`)} | ${text.app}`}</title>
      <div className="mx-auto flex max-w-200 flex-wrap items-center justify-between gap-3 print:hidden">
        <BigButton asChild variant="secondary" className="w-auto px-5">
          <Link to={`/pacient/visites/${date}`}>
            <ArrowLeft aria-hidden />
            {text.itinerary.back}
          </Link>
        </BigButton>
        <BigButton className="w-auto px-5" onClick={() => window.print()}>
          <Printer aria-hidden />
          {text.itinerary.print}
        </BigButton>
      </div>
      <main className="mx-auto mt-4 max-w-200 print:mt-0 print:max-w-none">
        <PortalQuery query={visit}>{(data) => <Sheet visit={data} />}</PortalQuery>
      </main>
    </div>
  )
}

function Sheet({ visit }: { visit: PortalVisit }) {
  const { participant_id } = usePortalSession()
  const study = useTrials().data?.[0]?.name ?? ''
  const name = `Visita ${lowerFirst(text.progress.name(visit.visit_name))}`
  const minutes = minutesBetween(visit.arrival, visit.ends_at)
  const fromData = [...new Set(visit.steps.flatMap((step) => step.guide.bring))]
  const bring = fromData.length > 0 ? fromData.map(lowerFirst) : text.itinerary.bringDefault
  const buildings = text.visit.building(visit.buildings)
  return (
    <article className="rounded-panel bg-surface px-6 py-6 shadow-sm print:rounded-none print:px-0 print:py-0 print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <Logo />
        <p className="text-right">
          <span className="block text-ink-soft">{text.itinerary.participant}</span>
          <span className="block text-portal-lead font-semibold">{participant_id}</span>
        </p>
      </header>
      <p className="mt-6 text-ink-soft">{text.itinerary.unit(study)}</p>
      <h1 className="mt-1 inline-block border-b-4 border-brand-action pb-1 text-portal-date font-semibold">
        {text.itinerary.title(name)}
      </h1>
      <p className="mt-4">
        <strong className="font-semibold">{text.itinerary.where}</strong> {text.itinerary.address}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        <div className="rounded-control bg-brand-soft px-4 py-3">
          <p className="text-ink-soft">{text.visit.day(visit.day_number, visit.day_count)}</p>
          <p className="text-portal-lead font-semibold">{upperFirst(formatDayLong(visit.date))}</p>
        </div>
        <div className="rounded-control bg-brand-soft px-4 py-3">
          <p className="text-ink-soft">{text.itinerary.arrival}</p>
          <p className="text-portal-lead font-semibold">{text.itinerary.arrivalValue(formatTime(visit.arrival), buildings)}</p>
          <p>{text.itinerary.durationLine(text.visit.durationValue(minutes), formatTime(visit.ends_at))}</p>
        </div>
      </div>
      <ol className="mt-6 divide-y divide-line border-y border-line">
        {visit.steps.map((step) => (
          <ItineraryStep key={step.start} step={step} />
        ))}
      </ol>
      <p className="mt-6">
        <strong className="font-semibold">{text.itinerary.bring}</strong> {formatList(bring)}.
      </p>
      <p className="mt-2">
        <strong className="font-semibold">{text.itinerary.questions}</strong> {text.itinerary.questionsText}
      </p>
      <p className="mt-8 text-sm text-ink-soft">{text.itinerary.footer}</p>
    </article>
  )
}

/** La preparació surt de la guia de la prova: el dejú, el que cal fer abans i l'acompanyant. */
function preparation({ guide }: PortalStep): string {
  const parts = [guide.fasting, ...guide.before].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' ') : text.itinerary.noPreparation
}

function ItineraryStep({ step }: { step: PortalStep }) {
  return (
    <li className="flex gap-4 py-4 break-inside-avoid">
      <span className="w-20 shrink-0 text-portal-date font-semibold whitespace-nowrap tabular-nums">{formatTime(step.start)}</span>
      <div className="min-w-0">
        <p className="text-portal-lead font-semibold">{step.guide.name}</p>
        <p className="text-ink-soft">{text.itinerary.stepMeta(minutesBetween(step.start, step.end), step.building)}</p>
        <p className="mt-1 text-sm">
          <strong className="font-semibold">{text.itinerary.preparation}</strong> {preparation(step)}
        </p>
      </div>
    </li>
  )
}
