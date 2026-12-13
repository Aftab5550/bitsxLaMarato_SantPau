import type { UseQueryResult } from '@tanstack/react-query'
import {
  ArrowLeft, ChevronDown, CircleCheck, Clock, LogOut, Palette, Phone, Siren, Users,
  type LucideIcon,
} from 'lucide-react'
import { Dialog as DialogPrimitive, DropdownMenu as Menu } from 'radix-ui'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { PortalVisitState } from '@/api/portal-contract'
import { PaletteMenu } from '@/components/palette-menu'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { IS_DEMO } from '@/api/demo'
import { errorText, useFamily, usePortalLogout, usePortalSession } from './api'
import { bringIntoView } from './scroll'
import { STATES } from './states'
import { text } from './text'
import { useFirstLocation } from './first-location'

/** Botó gros: 56 px d'alt com a mínim, i el text pot ocupar dues línies. */
export function BigButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      className={cn(
        'h-auto min-h-14 w-full px-5 py-3 text-center text-portal font-semibold whitespace-normal [&_svg]:size-6',
        className,
      )}
      {...props}
    />
  )
}

// ---------- Marc de pantalla ----------

interface PortalScreenProps {
  title: string
  /** Text petit damunt del títol. */
  eyebrow?: string
  /** A Inici els telèfons són a la barra de baix. */
  hideCall?: boolean
  /** A Inici, "Tancar sessió" es veu sense obrir el menú, i el menú del compte no hi és. */
  showLogout?: boolean
  back?: { to: string; label: string }
  /**
   * Entre la capçalera i el contingut: el menú de dalt del participant. Omple tota la pantalla d'un mòbil,
   * i per això el títol es repeteix sota i, en tocar una casella, la pantalla baixa fins allà.
   */
  top?: ReactNode
  children: ReactNode
}

export function PortalScreen({
  title, eyebrow, hideCall = false, showLogout = false, back, top, children,
}: PortalScreenProps) {
  const session = usePortalSession()
  const heading = useRef<HTMLHeadingElement>(null)
  // En entrar, la pantalla es queda a dalt. Després, cada toc porta al títol, encara que sigui la mateixa pantalla.
  const { key, pathname, search } = useLocation()
  const opened = useFirstLocation() === key
  const shown = useRef({ pathname, search })
  useEffect(() => {
    // Un altre pas del mateix formulari: ja s'encarrega del seu títol.
    const onlyStep = shown.current.pathname === pathname && shown.current.search !== search
    shown.current = { pathname, search }
    if (!opened && !onlyStep) bringIntoView(heading.current)
  }, [opened, key, pathname, search])
  const titleClass = cn('font-semibold outline-none', eyebrow ? 'text-portal-date' : 'text-portal-lead')

  return (
    <div className="mx-auto w-full max-w-160 px-4 pb-8">
      <title>{`${title} | ${text.app}`}</title>
      <header className="flex min-h-18 flex-wrap items-center gap-2 py-2 print:hidden">
        <div className="min-w-0 flex-1 basis-24">
          {eyebrow && <p className="text-ink-soft">{eyebrow}</p>}
          {top ? (
            <p className={titleClass}>{title}</p>
          ) : (
            <h1 ref={heading} tabIndex={-1} className={titleClass}>{title}</h1>
          )}
        </div>
        <ColorsButton compact />
        {!hideCall && <CallButton />}
        {showLogout ? <LogoutButton /> : <AccountMenu />}
      </header>
      {session.kind === 'relative' && session.permissions.includes('view_agenda') && (
        <p className="mb-4 rounded-control bg-info-bg px-4 py-2 text-info">{text.watching(session.participant_id)}</p>
      )}
      {top}
      {/* Prou alt perquè el títol pugui arribar a dalt encara que el contingut sigui curt o s'estigui carregant. */}
      <div className={cn(top && 'min-h-[calc(100dvh-3rem)] pb-20 print:min-h-0 print:pb-0')}>
      {top && (
        <h1 ref={heading} tabIndex={-1} className={cn(titleClass, '-scroll-mt-14 mb-3 border-t border-line pt-4 print:border-0')}>
          {title}
        </h1>
      )}
      {back && (
        <Link
          to={back.to}
          className="mb-2 -ml-1 inline-flex min-h-14 items-center gap-2 rounded-control px-1 font-semibold text-brand-action print:hidden"
        >
          <ArrowLeft className="size-6 shrink-0" aria-hidden />
          {back.label}
        </Link>
      )}
      <main>{children}</main>
      </div>
    </div>
  )
}

/** Els números del centre són d'exemple i no truquen. El del contacte d'emergència, sí. */
/** `children`: un altre botó per obrir el mateix diàleg (la casella Trucar d'Inici). */
export function CallButton({ prominent = false, children }: { prominent?: boolean; children?: ReactNode }): ReactNode {
  const [calling, setCallingState] = useState<{ who: string; phone: string } | null>(null)
  const setCalling = (who: string, phone: string) => setCallingState({ who, phone })
  return (
    <DialogPrimitive.Root onOpenChange={() => setCallingState(null)}>
      <DialogPrimitive.Trigger asChild>
        {children ?? (
          <BigButton variant={prominent ? 'primary' : 'secondary'} className={prominent ? undefined : 'w-auto px-4'}>
            <Phone aria-hidden />
            {text.call.button}
          </BigButton>
        )}
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.call.title}>
        <ul className="mt-3 flex flex-col gap-3">
          {text.call.contacts.map((contact) => (
            // Com a l'original: el CAP en verd i l'hospital en vermell. En tocar-lo, truca de debò.
            <li key={contact.phone}>
              <a
                href={`tel:${contact.phone.replace(/\s/g, '')}`}
                onClick={() => setCalling(contact.detail.split('.')[0]!, contact.phone)}
                className={cn(
                  'flex items-start gap-3 rounded-panel px-5 py-4 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-action',
                  contact.tone === 'cap' ? 'bg-brand-action hover:bg-brand-strong' : 'bg-critical hover:bg-critical/90',
                )}
              >
                <Phone className="mt-1 size-6 shrink-0" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-portal-lead font-semibold">{contact.name}</span>
                  <span className="block">{contact.detail}</span>
                  <span className="mt-1 block text-portal-date font-semibold">{contact.phone}</span>
                </span>
              </a>
            </li>
          ))}
          <EmergencyContact />
        </ul>
        <DialogPrimitive.Description className="mt-3 text-ink-soft">{text.call.example}</DialogPrimitive.Description>
        {calling && (
          <div role="status" className="mt-4 flex flex-col gap-3 rounded-control bg-brand-soft px-4 py-3 text-brand-strong">
            <p className="font-semibold">{text.call.connecting(calling.who, calling.phone)}</p>
            <BigButton variant="secondary" onClick={() => setCallingState(null)}>{text.call.cancel}</BigButton>
          </div>
        )}
        <DialogPrimitive.Close asChild>
          <BigButton className="mt-6 bg-ink hover:bg-ink/90">
            {text.call.close}
          </BigButton>
        </DialogPrimitive.Close>
      </PortalDialog>
    </DialogPrimitive.Root>
  )
}

function EmergencyContact() {
  const family = useFamily({ enabled: usePortalSession().kind === 'participant' })
  const contact = family.data?.relatives.find((relative) => relative.emergency && relative.phone)
  if (!contact) return null
  return (
    <li className="rounded-panel border border-line-strong px-5 py-4">
      <p className="font-semibold">
        {text.family.cardTitle(contact.name, contact.label, text.family.relation[contact.relation])}
      </p>
      <p className="text-ink-soft">{text.call.emergency}</p>
      <PhoneNumber phone={contact.phone} />
    </li>
  )
}

/** Els de mostra porten 000 00: es veuen, però no truquen. A la demo no en truca cap. */
export function PhoneNumber({ phone }: { phone: string }) {
  if (IS_DEMO || phone.replace(/\s/g, '').includes('00000')) return <p className="text-portal-date font-semibold">{phone}</p>
  return (
    <BigButton asChild className="mt-2">
      <a href={`tel:${phone.replace(/\s/g, '')}`}>
        <Phone aria-hidden />
        {phone}
      </a>
    </BigButton>
  )
}

/** És text i no un enllaç: un toc per error no ha de trucar a emergències. */
export function UrgentNote() {
  return (
    <p className="sticky top-0 z-30 mb-5 flex items-center gap-3 rounded-control bg-critical-bg px-4 py-3 font-semibold text-critical [@media(max-height:30rem)]:static">
      <Siren className="size-6 shrink-0" aria-hidden />
      {text.urgent}
    </p>
  )
}

/** Cada diàleg porta el seu botó de tancar dins del contingut, gros i amb text. */
export function PortalDialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/40" />
      <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-120 -translate-x-1/2 -translate-y-1/2 overflow-y-auto wrap-anywhere rounded-panel bg-surface p-6 text-portal shadow-xl">
        <DialogPrimitive.Title className="text-portal-lead font-semibold">{title}</DialogPrimitive.Title>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

/** "P001" es queda igual; "Filla de P001" fa "FP". */
function initials(label: string): string {
  if (/^\S{1,4}$/.test(label)) return label
  return label
    .split(/\s+/)
    .filter((word) => /^\p{Lu}/u.test(word))
    .map((word) => word[0])
    .join('')
    .slice(0, 3)
}

const menuItem =
  'flex min-h-14 cursor-pointer items-center gap-3 rounded-control px-4 outline-none select-none data-highlighted:bg-brand-soft data-highlighted:text-brand-strong [&_svg]:size-6 [&_svg]:shrink-0'

/** Les paletes per a daltonisme, sempre a mà: també abans d'entrar. */
export function ColorsButton({ compact = false }: { compact?: boolean }) {
  return (
    <PaletteMenu large>
      <BigButton
        variant="secondary"
        className={compact ? 'w-auto flex-col gap-0 rounded-panel px-2 py-1 text-sm' : 'w-auto rounded-full px-4'}
      >
        <Palette aria-hidden />
        {text.colors}
      </BigButton>
    </PaletteMenu>
  )
}

function LogoutButton() {
  const navigate = useNavigate()
  const logout = usePortalLogout()
  return (
    <BigButton
      variant="secondary"
      className="w-auto rounded-full border-2 border-brand-action px-5 text-brand-action"
      disabled={logout.isPending}
      onClick={() => logout.mutate(undefined, { onSuccess: () => void navigate('/pacient/entrar') })}
    >
      {text.home.logout}
    </BigButton>
  )
}

function AccountMenu() {
  const session = usePortalSession()
  const navigate = useNavigate()
  const logout = usePortalLogout()
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <BigButton
          variant="quiet"
          className="size-14 rounded-panel bg-brand-soft px-0 text-portal-tab font-bold text-brand-strong hover:bg-brand-soft hover:ring-2 hover:ring-brand"
          aria-label={text.account.label(session.label)}
        >
          <span aria-hidden>{initials(session.label)}</span>
        </BigButton>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-64 rounded-panel border border-line-strong bg-surface p-2 text-portal shadow-lg"
        >
          <Menu.Label className="px-4 py-2 font-semibold">{session.label}</Menu.Label>
          {session.kind === 'participant' && (
            <Menu.Item className={menuItem} onSelect={() => void navigate('/pacient/familia')}>
              <Users aria-hidden />
              {text.family.title}
            </Menu.Item>
          )}
          <Menu.Item
            className={menuItem}
            onSelect={() => logout.mutate(undefined, { onSuccess: () => void navigate('/pacient/entrar') })}
          >
            <LogOut aria-hidden />
            {text.account.leave}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

// ---------- Peces comunes ----------

export const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="mt-10">
    <h2 id={id} className="text-portal-lead font-semibold">{title}</h2>
    <div className="mt-2 divide-y divide-line border-y border-line">{children}</div>
  </section>
)

export const Disclosure = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="group">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
      {title}
      <ChevronDown className="size-6 shrink-0 text-brand-action group-open:rotate-180" aria-hidden />
    </summary>
    <div className="pb-4">{children}</div>
  </details>
)

interface ViewSwitchProps<T extends string> {
  label: string
  options: readonly { id: T; label: string; icon: LucideIcon }[]
  value: T
  onChange: (value: T) => void
}

/** Dues vistes d'una mateixa pantalla. Botons grossos, amb la triada ben marcada. */
export function ViewSwitch<T extends string>({ label, options, value, onChange }: ViewSwitchProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 print:hidden">
      {options.map(({ id, label: name, icon: Icon }) => (
        <BigButton
          key={id}
          variant={id === value ? 'primary' : 'secondary'}
          className="w-auto flex-1 basis-36 px-3"
          aria-pressed={id === value}
          onClick={() => onChange(id)}
        >
          <Icon aria-hidden />
          {name}
        </BigButton>
      ))}
    </div>
  )
}

/** Si l'equip ja ho ha vist. Icona, text i color. */
export function ReviewState({ done, children }: { done: boolean; children: ReactNode }) {
  const Icon = done ? CircleCheck : Clock
  return (
    <p
      className={cn(
        'mt-2 flex w-fit items-start gap-2 rounded-block px-2.5 py-1 font-semibold',
        done ? 'bg-brand-soft text-brand-strong' : 'bg-warning-bg text-warning',
      )}
    >
      <Icon className="mt-0.5 size-6 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

// ---------- Estats ----------

/** Icona i text: mai només color. */
export function VisitState({ state }: { state: PortalVisitState }) {
  const { icon: Icon, className } = STATES[state]
  return (
    <span className={cn('inline-flex min-h-8 items-center gap-2 rounded-block px-2.5 py-0.5 font-semibold', className)}>
      <Icon className="size-5 shrink-0" strokeWidth={2.25} aria-hidden />
      {text.state[state]}
    </span>
  )
}

/** Substitueix un formulari que ja s'ha enviat: rep el focus, que s'ha quedat sense lloc. */
export function Sent({ urgent = false, children }: { urgent?: boolean; children: ReactNode }) {
  const message = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    message.current?.focus()
  }, [])
  return (
    <p
      ref={message}
      role={urgent ? 'alert' : 'status'}
      tabIndex={-1}
      className="rounded-panel bg-brand-soft px-5 py-4 text-portal-lead font-semibold text-balance text-brand-strong outline-none"
    >
      {children}
    </p>
  )
}

/** Error d'una acció, al costat del botó que l'ha provocat. */
export function SendError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">
      {errorText(error, true)}
    </p>
  )
}

/** Càrrega, error amb reintent i dades. */
export function PortalQuery<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data)
  if (!query.isError) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">{text.status.loading}</span>
        <span className="h-40 animate-pulse rounded-panel bg-unavailable" />
        <span className="h-14 animate-pulse rounded-control bg-unavailable" />
      </div>
    )
  }
  return (
    <div role="alert" className="rounded-panel border border-critical p-5">
      <p className="font-semibold text-critical">{text.status.errorTitle}</p>
      <p className="mt-1">{errorText(query.error)}</p>
      <BigButton variant="secondary" className="mt-4" onClick={() => void query.refetch()}>
        {text.status.retry}
      </BigButton>
    </div>
  )
}

/** Una trucada fingida, com la de l'app original: s'obre la finestra, però no es truca a ningú. */
export function SimulatedCall({ name, detail, phone }: { name: string; detail: string; phone: string }) {
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <BigButton className="mt-2">
          <Phone aria-hidden />
          {text.family.call(name)}
        </BigButton>
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.family.calling(name)}>
        <div className="mt-6 flex flex-col items-center gap-2 text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-brand-action text-white motion-safe:animate-pulse">
            <Phone className="size-10" aria-hidden />
          </span>
          <p className="mt-2 text-portal-lead font-semibold">{detail}</p>
          <p className="text-portal-date font-semibold">{phone}</p>
        </div>
        <DialogPrimitive.Description className="mt-4 text-center text-ink-soft">{text.family.callSimulated}</DialogPrimitive.Description>
        <DialogPrimitive.Close asChild>
          <BigButton className="mt-6 bg-critical hover:bg-critical/90">{text.family.hangUp}</BigButton>
        </DialogPrimitive.Close>
      </PortalDialog>
    </DialogPrimitive.Root>
  )
}
