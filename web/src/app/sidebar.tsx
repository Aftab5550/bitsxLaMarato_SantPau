import { NavLink } from 'react-router'
import { Logo } from '@/components/logo'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'
import { navigationFor } from './navigation'
import { useSession } from './session'

export function Sidebar() {
  const { user, open_incidents } = useSession()
  return (
    <div className="relative flex w-54 shrink-0 flex-col gap-6 overflow-y-auto border-r border-line px-3 py-5 print:hidden">
      <div className="px-2">
        <Logo />
      </div>
      <nav aria-label={ca.nav.label}>
        <ul className="flex flex-col gap-0.5">
          {navigationFor(user).map(({ view, to, icon: Icon }) => (
            <li key={view}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'group flex h-9.5 items-center gap-2.5 rounded-control px-3 text-item',
                    isActive ? 'bg-brand-soft text-brand-strong' : 'hover:bg-page',
                  )
                }
              >
                <Icon
                  className="size-4.5 shrink-0 text-ink-soft group-aria-[current=page]:text-brand-action"
                  aria-hidden
                />
                {ca.nav[view]}
                {view === 'incidents' && open_incidents > 0 && (
                  <span className="ml-auto text-small font-semibold text-ink-soft group-aria-[current=page]:text-brand-strong">
                    <span aria-hidden>{open_incidents}</span>
                    <span className="sr-only">, {ca.nav.pendingDecisions(open_incidents)}</span>
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
