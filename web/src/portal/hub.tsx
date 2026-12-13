import {
  ArrowUp, CalendarDays, Check, ChevronRight, CircleQuestionMark, House, MessagesSquare, Microscope, Paperclip, Phone, Users,
  Watch, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useLocation } from 'react-router'
import type { PortalAgenda } from '@/api/portal-contract'
import { formatDayMonthShort } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { usePortalCan, usePortalSession, useVisits } from './api'
import { BigButton, CallButton, PortalScreen } from './components'
import { backToTop } from './scroll'
import { text } from './text'

interface Tile { to: string; label: string; icon: LucideIcon; also?: string[] }

/**
 * El menú: 6 caselles amb icona, i la darrera és Trucar.
 * Diari i xat és una sola pantalla; Calendari i preparació són a Inici.
 */
function tilesFor(kind: 'participant' | 'relative'): Tile[] {
  const t = text.home.tiles
  const home: Tile = { to: '/pacient', label: t.home, icon: House }
  // El familiar no té xat, diari, dispositius, família ni material: té el calendari i Ajuda.
  if (kind === 'relative') {
    return [
      home,
      { to: '/pacient/visites', label: t.calendar, icon: CalendarDays },
      { to: '/pacient/ajuda', label: t.help, icon: CircleQuestionMark },
    ]
  }
  return [
    home,
    { to: '/pacient/xat', label: t.diaryChat, icon: MessagesSquare, also: ['/pacient/diari'] },
    { to: '/pacient/familia', label: t.family, icon: Users },
    { to: '/pacient/dispositius', label: t.devices, icon: Watch },
    { to: '/pacient/material', label: t.material, icon: Paperclip },
  ]
}

const tileClass =
  'flex h-full min-h-20 w-full flex-col items-center justify-center gap-1 rounded-panel border border-line-strong bg-surface px-1 py-2 text-center text-base leading-tight font-semibold hyphens-auto hover:bg-page active:bg-brand-soft'

interface HubScreenProps {
  title: string
  /** "Inici › Diari i xat". A Inici, "Les meves visites". */
  crumb: string
  back?: { to: string; label: string }
  children: ReactNode
}

/** Capçalera, menú, on és de l'estudi i el botó Estudi; després, el contingut de la pantalla. */
export function HubScreen({ title, crumb, back, children }: HubScreenProps) {
  return (
    <PortalScreen title={title} eyebrow={crumb} hideCall showLogout back={back} top={<ParticipantHub />}>
      {children}
    </PortalScreen>
  )
}

function ParticipantHub() {
  const { kind } = usePortalSession()
  const seesAgenda = usePortalCan('view_agenda')
  const visits = useVisits({ enabled: seesAgenda })
  return (
    <div className="mb-8 print:hidden">
      <HubMenu tiles={tilesFor(kind)} />
      {visits.data && <StudyTimeline agenda={visits.data} />}
      {kind === 'participant' && <StudyCard />}
    </div>
  )
}

function HubMenu({ tiles }: { tiles: Tile[] }) {
  const { pathname } = useLocation()
  const { kind } = usePortalSession()
  const path = pathname.replace(/\/$/, '')
  // Les visites, l'agenda d'un dia i els canvis són part d'Inici (o de Calendari, per al familiar).
  const agenda = /^\/pacient\/(visites|cancellar|no-puc-venir)(\/|$)/.test(path)
  const active = (to: string, also: string[]) =>
    path === to || also.includes(path) ||
    (agenda && (kind === 'participant' ? to === '/pacient' : to === '/pacient/visites'))
  const nav = useRef<HTMLElement>(null)
  return (
    <>
    <nav ref={nav} tabIndex={-1} aria-label={text.home.menu} className="outline-none">
      <ul className="grid grid-cols-3 gap-2">
        {tiles.map(({ to, label, icon: Icon, also = [] }) => {
          const current = active(to, also)
          return (
            <li key={label}>
              <Link
                to={to}
                aria-current={current ? 'page' : undefined}
                className={cn(tileClass, current && 'border-brand-action bg-brand-action text-white hover:bg-brand-strong')}
              >
                <Icon className="size-7 shrink-0" aria-hidden />
                {label}
              </Link>
            </li>
          )
        })}
        <li>
          {/* El mateix diàleg que el botó Trucar de les altres pantalles. */}
          <CallButton>
            <button type="button" className={cn(tileClass, 'border-2 border-brand-action text-brand-action')}>
              <Phone className="size-7 shrink-0" aria-hidden />
              {text.home.tiles.call}
            </button>
          </CallButton>
        </li>
      </ul>
    </nav>
    <BackToMenu nav={nav} />
    </>
  )
}

/** Quan el menú queda amunt, fora de la vista, una barra fixa hi torna. Opaca, perquè no tapi mig botó. */
function BackToMenu({ nav }: { nav: RefObject<HTMLElement | null> }) {
  const [away, setAway] = useState(false)
  useEffect(() => {
    if (!nav.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setAway(!entry!.isIntersecting))
    observer.observe(nav.current)
    return () => observer.disconnect()
  }, [nav])
  if (!away) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-surface px-4 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] [@media(max-height:30rem)]:hidden print:hidden">
      <BigButton
        variant="quiet"
        className="mx-auto flex min-h-12 max-w-160 py-1.5"
        onClick={() => backToTop(nav.current)}
      >
        <ArrowUp aria-hidden />
        {text.home.backToMenu}
      </BigButton>
    </div>
  )
}

/** Les visites de l'estudi d'esquerra a dreta. Comença amb la d'ara a la vista. */
function StudyTimeline({ agenda: { stages } }: { agenda: PortalAgenda }) {
  const { kind, participant_id } = usePortalSession()
  if (stages.length === 0) return null
  const last = stages.length - 1
  return (
    <section aria-labelledby="progres" className="mt-6 rounded-panel border border-line-strong bg-surface px-4 py-4">
      <h2 id="progres" className="text-portal-tab font-semibold tracking-wide text-ink-soft uppercase">
        {kind === 'participant' ? text.home.timeline : text.home.timelineOf(participant_id)}
      </h2>
      {/* Comença pel principi; es llisca cap a la dreta. La línia passa pel mig dels cercles. */}
      <ol className="mt-3 -mx-1 flex snap-x snap-proximity scroll-px-1 overflow-x-auto overscroll-x-contain px-1 pb-3 [scrollbar-width:thin]">
        {stages.map(({ position, name, date, state }, index) => {
          const content = (
            <>
              <span
                aria-hidden
                className={cn(
                  'relative z-20 flex size-9 items-center justify-center rounded-full border-2 font-semibold',
                  state === 'done' && 'border-brand-action bg-brand-soft text-brand-strong',
                  state === 'now' && 'border-brand-strong bg-brand-strong text-white',
                  state === 'next' && 'border-line-strong bg-surface text-ink-soft',
                )}
              >
                {state === 'done' ? <Check className="size-5" strokeWidth={3} /> : position}
              </span>
              <span className={cn('text-sm font-semibold uppercase', state === 'now' ? 'text-brand-strong' : 'text-ink-soft')}>
                {text.progress.state[state]}
              </span>
              <span className="leading-tight font-semibold">{text.progress.name(name)}</span>
              <span className="text-sm text-ink-soft">{date ? formatDayMonthShort(date) : text.progress.noDate}</span>
            </>
          )
          const box = cn(
            'flex h-full w-28 flex-col items-center gap-1 rounded-panel px-2 py-2 text-center',
            state === 'now' && 'bg-brand-soft ring-2 ring-brand-action ring-inset',
          )
          // La línia: 8 px de marge + 18 px fins al mig del cercle. La primera comença al mig; la darrera hi acaba.
          const done = state === 'done'
          return (
            <li key={position} className="relative shrink-0 snap-start" aria-current={state === 'now' ? 'step' : undefined}>
              <span
                aria-hidden
                className={cn(
                  'pointer-events-none absolute top-[25px] z-10 h-0.5',
                  index === 0 ? 'left-1/2' : 'left-0',
                  index === last ? 'right-1/2' : 'right-0',
                  done ? 'bg-brand-action' : 'bg-line-strong',
                )}
              />
              {date && state !== 'done' ? (
                <Link to={`/pacient/visites/${date}`} className={cn(box, 'hover:bg-brand-soft')}>{content}</Link>
              ) : (
                <div className={box}>{content}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** El botó fosc, de tot l'ample, que porta a Estudi. */
function StudyCard() {
  const { pathname } = useLocation()
  return (
    <Link
      to="/pacient/estudi"
      aria-current={pathname === '/pacient/estudi' ? 'page' : undefined}
      className="mt-4 flex w-full items-center gap-4 rounded-panel bg-brand-strong px-5 py-4 text-white hover:bg-ink aria-[current=page]:ring-4 aria-[current=page]:ring-brand"
    >
      <Microscope className="size-9 shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-portal-lead font-semibold">{text.home.studyCard}</span>
        <span>{text.home.studyCardDetail}</span>
      </span>
      <ChevronRight className="size-6 shrink-0" aria-hidden />
    </Link>
  )
}
