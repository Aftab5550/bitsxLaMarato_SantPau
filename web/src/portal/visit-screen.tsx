import { CalendarPlus, ChevronRight, ExternalLink, FileText } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import type { PortalStep, PortalVisit } from '@/api/portal-contract'
import { formatDayLong, formatTime } from '@/lib/dates'
import { lowerFirst, upperFirst } from '@/lib/text'
import { isOpenRequest, usePortalSession, useVisit } from './api'
import { BuildingMap } from './building-map'
import { BigButton, PortalDialog, PortalQuery, VisitState } from './components'
import { ConfirmVisit } from './confirm-visit'
import { downloadCalendar, googleCalendarUrl } from './ics'
import { RequestStatus } from './request-status'
import { HubScreen } from './hub'
import { minutesBetween } from './duration'
import { text } from './text'
import { cn } from '@/lib/utils'

const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Hospital+de+Sant+Pau%2C+Carrer+de+Sant+Quint%C3%AD+89%2C+Barcelona'

export function VisitScreen() {
  const visit = useVisit(useParams().date!)
  return (
    <HubScreen title={text.visit.title} crumb={text.visit.crumb} back={{ to: '/pacient/visites', label: text.visit.back }}>
      <PortalQuery query={visit}>{(data) => <Visit visit={data} />}</PortalQuery>
    </HubScreen>
  )
}

/** En imprimir, totes les proves surten obertes. Després queden com estaven. */
function usePrintOpen() {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    let closed: HTMLDetailsElement[] = []
    const open = () => {
      closed = [...(list.current?.querySelectorAll('details') ?? [])].filter((item) => !item.open)
      for (const item of closed) item.open = true
    }
    const restore = () => {
      for (const item of closed) item.open = false
    }
    window.addEventListener('beforeprint', open)
    window.addEventListener('afterprint', restore)
    return () => {
      window.removeEventListener('beforeprint', open)
      window.removeEventListener('afterprint', restore)
    }
  }, [])
  return list
}

function Visit({ visit }: { visit: PortalVisit }) {
  const { kind } = usePortalSession()
  const steps = usePrintOpen()
  const bring = [...new Set(visit.steps.flatMap((step) => step.guide.bring))]
  const upcoming = visit.state !== 'done' && visit.state !== 'cancelled'
  const detail = text.stateDetail[visit.state]
  const minutes = minutesBetween(visit.arrival, visit.ends_at)
  const cancelOpen = isOpenRequest(visit.request)
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-ink-soft">
          {text.home.cancelledWhich(lowerFirst(text.progress.name(visit.visit_name)), visit.day_number, visit.day_count)}
        </p>
        <h2 className="text-portal-date font-semibold text-balance">{upperFirst(formatDayLong(visit.date))}</h2>
        <div className="mt-2">
          <VisitState state={visit.state} />
        </div>
        {detail && <p className="mt-2 font-semibold">{detail}</p>}
      </div>
      {/* Sempre hi és, encara que no hi hagi res a fer: si l'enviament ha fallat, l'error s'ha de poder llegir. */}
      <div className="flex flex-col gap-3 empty:hidden">
        <RequestStatus request={visit.request} />
        {/* Sempre el mateix component: si li treuen el permís, la casella marxa però l'error es continua llegint. */}
        <div className={visit.can_confirm || visit.confirmed ? 'rounded-panel bg-brand-soft px-4 py-3' : 'empty:hidden'}>
          <ConfirmVisit visit={visit} checkbox label={text.confirm.checkboxDay} />
        </div>
      </div>
      {upcoming && (
        <section aria-labelledby="resum" className="rounded-panel bg-warning-bg px-5 py-4">
          <h3 id="resum" className="text-sm font-semibold tracking-wide text-ink-soft uppercase">{text.visit.summary}</h3>
          <dl className="mt-2 divide-y divide-line">
            <SummaryRow label={text.visit.arrival}>{formatTime(visit.arrival)}</SummaryRow>
            <SummaryRow label={text.visit.place}>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {text.visit.placeValue(visit.buildings)}
                <MapAccess buildings={visit.buildings} />
              </span>
            </SummaryRow>
            <SummaryRow label={text.visit.duration}>{text.visit.durationValue(minutes)}</SummaryRow>
            <SummaryRow label={text.visit.endTime}>{formatTime(visit.ends_at)}</SummaryRow>
          </dl>
        </section>
      )}
      <section aria-labelledby="proves">
        <h3 id="proves" className="text-portal-lead font-semibold">{text.visit.tests}</h3>
        <ol ref={steps} className="mt-3 flex flex-col gap-3">
          {visit.steps.map((step, index) => (
            <li key={step.start}>
              <Step step={step} position={index + 1} />
            </li>
          ))}
        </ol>
        {/* Al paper, una sola llista per a tot el dia. */}
        {bring.length > 0 && (
          <div className="mt-4 hidden print:block">
            <h4 className="font-semibold">{text.visit.bring}</h4>
            <List items={bring} />
          </div>
        )}
        <p className="mt-3 text-ink-soft">{text.visit.example}</p>
      </section>
      {upcoming && (
        <div className="flex flex-col gap-3 print:hidden">
          <BigButton asChild>
            <Link to={`/pacient/visites/${visit.date}/itinerari`}>
              <FileText aria-hidden />
              {text.visit.itinerary}
            </Link>
          </BigButton>
          <OutsideLink href={googleCalendarUrl(visit)} className="border-2 border-info text-info">
            {text.visit.googleCalendar}
          </OutsideLink>
          <BigButton variant="secondary" onClick={() => downloadCalendar(visit)}>
            <CalendarPlus aria-hidden />
            {text.visit.calendar}
          </BigButton>
          {kind === 'participant' && visit.can_request && !cancelOpen && (
            <BigButton asChild variant="danger">
              <Link to={`/pacient/cancellar?dia=${visit.date}`}>{text.visit.cancel}</Link>
            </BigButton>
          )}
          {visit.can_request && !cancelOpen && (
            <BigButton asChild variant="quiet" className="text-critical underline">
              <Link to={`/pacient/no-puc-venir/${visit.date}`}>
                {kind === 'participant' ? text.visit.change : text.request.titleRelative}
              </Link>
            </BigButton>
          )}
        </div>
      )}
    </div>
  )
}

const SummaryRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
    <dt className="text-ink-soft">{label}</dt>
    <dd className="text-portal-lead font-semibold sm:text-right">{children}</dd>
  </div>
)

/** El plànol i com arribar-hi, que abans eren a la pàgina: ara en una finestra. */
function MapAccess({ buildings }: { buildings: PortalVisit['buildings'] }) {
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-surface px-3 text-base font-semibold text-brand-action"
        >
          {text.visit.mapAccess}
        </button>
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.visit.map}>
        <DialogPrimitive.Description className="mt-1">{text.visit.mapDetail(buildings)}</DialogPrimitive.Description>
        <BuildingMap buildings={buildings} />
        <ul className="mt-4 flex flex-col gap-2">
          <li className="font-semibold">{text.itinerary.address}</li>
          <li>{text.visit.metro}</li>
          <li>{text.visit.entry}</li>
          <li>{text.visit.wheelchair}</li>
        </ul>
        <OutsideLink href={MAPS_URL} className="mt-4">{text.visit.openMaps}</OutsideLink>
        <DialogPrimitive.Close asChild>
          <BigButton variant="secondary" className="mt-3">{text.visit.close}</BigButton>
        </DialogPrimitive.Close>
      </PortalDialog>
    </DialogPrimitive.Root>
  )
}

const OutsideLink = ({ href, className, children }: { href: string; className?: string; children: string }) => (
  <BigButton asChild variant="secondary" className={cn('print:hidden', className)}>
    <a href={href} target="_blank" rel="noreferrer">
      <ExternalLink aria-hidden />
      {children}
      <span className="sr-only">, {text.visit.opensOutside}</span>
    </a>
  </BigButton>
)

function Step({ step: { start, end, building, guide }, position }: { step: PortalStep; position: number }) {
  return (
    <div className="flex gap-4 rounded-panel border border-line-strong bg-surface px-4 py-4">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-strong font-semibold text-white"
      >
        {position}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-portal-date font-semibold tabular-nums">{formatTime(start)}</p>
        <p className="text-portal-lead font-semibold">{guide.name}</p>
        <p className="text-ink-soft">{text.visit.stepMeta(minutesBetween(start, end), building)}</p>
        <details className="group mt-1">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-brand-action underline [&::-webkit-details-marker]:hidden">
            {text.visit.preparation}
            <ChevronRight className="size-5 shrink-0 group-open:rotate-90 print:hidden" aria-hidden />
          </summary>
          <div className="flex flex-col gap-4 pt-2 pb-1">
            <GuideParts guide={guide} />
          </div>
        </details>
      </div>
    </div>
  )
}

function GuideParts({ guide }: { guide: PortalStep['guide'] }) {
  return (
    <>
      <Part title={text.visit.what}>
        <p>{guide.what}</p>
      </Part>
      {guide.warn && guide.warn.length > 0 && (
        <Part title={text.visit.warn} className="rounded-control bg-warning-bg px-4 py-3">
          <List items={guide.warn} />
        </Part>
      )}
      {guide.fasting && (
        <Part title={text.visit.fasting}>
          <p>{guide.fasting}</p>
        </Part>
      )}
      {guide.medication && (
        <Part title={text.visit.medication}>
          <p>{guide.medication}</p>
        </Part>
      )}
      {guide.before.length > 0 && (
        <Part title={text.visit.before}>
          <List items={guide.before} />
        </Part>
      )}
      {guide.bring.length > 0 && (
        <Part title={text.visit.bring} className="print:hidden">
          <List items={guide.bring} />
        </Part>
      )}
      {guide.companion && (
        <Part title={text.visit.companion}>
          <p>{guide.companion}</p>
        </Part>
      )}
      {guide.after.length > 0 && (
        <Part title={text.visit.after}>
          <List items={guide.after} />
        </Part>
      )}
    </>
  )
}

const Part = ({ title, className, children }: { title: string; className?: string; children: ReactNode }) => (
  <div className={className}>
    <h4 className="font-semibold text-brand-strong">{title}</h4>
    {children}
  </div>
)

const List = ({ items }: { items: readonly string[] }) => (
  <ul className="list-disc pl-6">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
)
