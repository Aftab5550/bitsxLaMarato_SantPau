import type { UseQueryResult } from '@tanstack/react-query'
import {
  ArrowLeft, ChevronDown, CircleCheck, CircleUserRound, Clock, LogOut, Phone, Siren, Users,
  type LucideIcon,
} from 'lucide-react'
import { Dialog as DialogPrimitive, DropdownMenu as Menu } from 'radix-ui'
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { PortalVisitState } from '@/api/portal-contract'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { errorText, useFamily, usePortalLogout, usePortalSession } from './api'
import { STATES } from './states'
import { text } from './text'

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
  back?: { to: string; label: string }
  children: ReactNode
}

export function PortalScreen({ title, back, children }: PortalScreenProps) {
  const session = usePortalSession()
  const heading = useRef<HTMLHeadingElement>(null)
  // En obrir la web el focus es queda on és. En canviar de pantalla, va al títol.
  const opened = useLocation().key === 'default'
  useEffect(() => {
    if (!opened) heading.current?.focus()
  }, [opened])

  return (
    <div className="mx-auto w-full max-w-160 px-4 pb-8">
      <title>{`${title} | ${text.app}`}</title>
      <header className="flex min-h-18 flex-wrap items-center gap-2 py-2 print:hidden">
        <h1 ref={heading} tabIndex={-1} className="min-w-0 flex-1 basis-24 text-portal-lead font-semibold outline-none">
          {title}
        </h1>
        <CallButton />
        <AccountMenu />
      </header>
      {session.kind === 'relative' && session.permissions.includes('view_agenda') && (
        <p className="mb-4 rounded-control bg-info-bg px-4 py-2 text-info">{text.watching(session.participant_id)}</p>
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
  )
}

/** Els números del centre són d'exemple i no truquen. El del contacte d'emergència, sí. */
export function CallButton({ prominent = false }: { prominent?: boolean }): ReactNode {
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <BigButton variant={prominent ? 'primary' : 'secondary'} className={prominent ? undefined : 'w-auto px-4'}>
          <Phone aria-hidden />
          {text.call.button}
        </BigButton>
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.call.title}>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {text.call.contacts.map((contact) => (
            <li key={contact.phone} className="py-3">
              <p className="font-semibold">{contact.name}</p>
              <p className="text-ink-soft">{contact.detail}</p>
              <PhoneNumber phone={contact.phone} />
            </li>
          ))}
          <EmergencyContact />
        </ul>
        <DialogPrimitive.Description className="mt-3 text-ink-soft">{text.call.example}</DialogPrimitive.Description>
        <DialogPrimitive.Close asChild>
          <BigButton variant="secondary" className="mt-6">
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
    <li className="py-3">
      <p className="font-semibold">
        {text.family.cardTitle(contact.name, contact.label, text.family.relation[contact.relation])}
      </p>
      <p className="text-ink-soft">{text.call.emergency}</p>
      <PhoneNumber phone={contact.phone} />
    </li>
  )
}

/** Els de mostra porten 000 00: es veuen, però no truquen. */
export function PhoneNumber({ phone }: { phone: string }) {
  if (phone.replace(/\s/g, '').includes('00000')) return <p className="text-portal-date font-semibold">{phone}</p>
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

const menuItem =
  'flex min-h-14 cursor-pointer items-center gap-3 rounded-control px-4 outline-none select-none data-highlighted:bg-brand-soft data-highlighted:text-brand-strong [&_svg]:size-6 [&_svg]:shrink-0'

function AccountMenu() {
  const session = usePortalSession()
  const navigate = useNavigate()
  const logout = usePortalLogout()
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <BigButton variant="quiet" className="w-14 px-0 [&_svg]:size-8" aria-label={text.account.label(session.label)}>
          <CircleUserRound aria-hidden />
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
