import { CalendarPlus, ChevronDown, ExternalLink, Printer } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useParams } from 'react-router'
import type { PortalStep, PortalVisit } from '@/api/portal-contract'
import { formatDayLong, formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { useVisit } from './api'
import { BuildingMap } from './building-map'
import { BigButton, PortalQuery, PortalScreen, VisitState } from './components'
import { ConfirmVisit } from './confirm-visit'
import { downloadCalendar, googleCalendarUrl } from './ics'
import { RequestLink, RequestStatus } from './request-status'
import { text } from './text'
import { cn } from '@/lib/utils'

const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Hospital+de+Sant+Pau%2C+Carrer+de+Sant+Quint%C3%AD+89%2C+Barcelona'

export function VisitScreen() {
  const visit = useVisit(useParams().date!)
  return (
    <PortalScreen title={text.visit.title} back={{ to: '/pacient/visites', label: text.visit.back }}>
      <PortalQuery query={visit}>{(data) => <Visit visit={data} />}</PortalQuery>
    </PortalScreen>
  )
}

/** En imprimir, totes les proves surten obertes. Després queden com estaven. */
function usePrintOpen() {
  const list = useRef<HTMLUListElement>(null)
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
  const steps = usePrintOpen()
  const bring = [...new Set(visit.steps.flatMap((step) => step.guide.bring))]
  const upcoming = visit.state !== 'done' && visit.state !== 'cancelled'
  const detail = text.stateDetail[visit.state]
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-portal-date font-semibold text-balance">{upperFirst(formatDayLong(visit.date))}</h2>
        <p className="mt-1 mb-2 text-ink-soft">{text.visit.day(visit.day_number, visit.day_count)}</p>
        <VisitState state={visit.state} />
        {detail && <p className="mt-2 font-semibold">{detail}</p>}
      </div>
      {upcoming && (
        <div className="rounded-panel bg-brand-soft px-5 py-4">
          {visit.state !== 'in_progress' && (
            <p className="text-portal-lead font-semibold">{text.visit.arrive(formatTime(visit.arrival))}</p>
          )}
          <p>{text.visit.building(visit.buildings)}</p>
          <p>{text.visit.ends(formatTime(visit.ends_at))}</p>
        </div>
      )}
      {/* Sempre hi és, encara que no hi hagi res a fer: si l'enviament ha fallat, l'error s'ha de poder llegir. */}
      <div className="flex flex-col gap-3 empty:hidden">
        <RequestStatus request={visit.request} />
        <ConfirmVisit visit={visit} />
        <RequestLink visit={visit} />
      </div>
      <section>
        <h3 className="text-portal-lead font-semibold">{text.visit.steps}</h3>
        <ul ref={steps} className="mt-2 divide-y divide-line border-y border-line">
          {visit.steps.map((step) => (
            <li key={step.start}>
              <Step step={step} showBuilding={visit.buildings.length > 1} />
            </li>
          ))}
        </ul>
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
        <>
          <section>
            <h3 className="text-portal-lead font-semibold">{text.visit.map}</h3>
            <p className="mt-1">{text.visit.mapDetail(visit.buildings)}</p>
            <BuildingMap buildings={visit.buildings} />
            <ul className="mt-4 flex flex-col gap-2">
              <li className="font-semibold">{text.visit.address}</li>
              <li>{text.visit.metro}</li>
              <li>{text.visit.entry}</li>
              <li>{text.visit.wheelchair}</li>
            </ul>
            <OutsideLink href={MAPS_URL} className="mt-4">{text.visit.openMaps}</OutsideLink>
          </section>
          <div className="flex flex-col gap-3 print:hidden">
            <BigButton variant="secondary" onClick={() => downloadCalendar(visit)}>
              <CalendarPlus aria-hidden />
              {text.visit.calendar}
            </BigButton>
            <OutsideLink href={googleCalendarUrl(visit)}>{text.visit.googleCalendar}</OutsideLink>
            <BigButton variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden />
              {text.visit.print}
            </BigButton>
          </div>
        </>
      )}
    </div>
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

function Step({ step: { start, building, guide }, showBuilding }: { step: PortalStep; showBuilding: boolean }) {
  return (
    <details className="group">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="w-14 shrink-0 font-semibold tabular-nums">{formatTime(start)}</span>
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{guide.name}</span>
          {showBuilding && <span className="block text-ink-soft">{text.visit.building([building])}</span>}
        </span>
        <ChevronDown className="size-6 shrink-0 text-ink-soft group-open:rotate-180 print:hidden" aria-hidden />
      </summary>
      <div className="flex flex-col gap-4 pb-5">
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
      </div>
    </details>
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
