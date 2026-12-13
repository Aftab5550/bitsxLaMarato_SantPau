import { LogOut, Palette, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router'
import { closeOpenEntries } from '@/lib/access-log'
import { Logo } from '@/components/logo'
import { PaletteMenu } from '@/components/palette-menu'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'
import { navigationFor } from './navigation'
import { useSession } from './session'

const STORAGE_KEY = 'menu-plegat'

/** Plegat només ensenya les icones. Es recorda en aquest navegador. */
export function Sidebar() {
  const { user, open_incidents } = useSession()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) === 'true' } catch { return false }
  })
  const toggle = () => {
    try { localStorage.setItem(STORAGE_KEY, String(!collapsed)) } catch { /* sense emmagatzematge */ }
    setCollapsed(!collapsed)
  }
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose
  const toggleLabel = collapsed ? ca.nav.expand : ca.nav.collapse
  const item = cn('flex h-9.5 items-center gap-2.5 rounded-control text-item', collapsed ? 'justify-center' : 'px-3')
  return (
    <div
      className={cn(
        'relative flex shrink-0 flex-col gap-6 overflow-x-hidden overflow-y-auto border-r border-line px-3 py-5 print:hidden',
        collapsed ? 'w-16' : 'w-54',
      )}
    >
      <div className={cn(collapsed ? 'px-1' : 'px-2')}>
        <Logo compact={collapsed} />
      </div>
      <nav aria-label={ca.nav.label}>
        <ul className="flex flex-col gap-0.5">
          {navigationFor(user).map(({ view, to, icon: Icon }) => (
            <li key={view}>
              <NavLink
                to={to}
                end={to === '/'}
                title={collapsed ? ca.nav[view] : undefined}
                className={({ isActive }) =>
                  cn('group relative', item, isActive ? 'bg-brand-soft text-brand-strong' : 'hover:bg-page')
                }
              >
                <Icon
                  className="size-4.5 shrink-0 text-ink-soft group-aria-[current=page]:text-brand-action"
                  aria-hidden
                />
                <span className={cn(collapsed && 'sr-only')}>{ca.nav[view]}</span>
                {view === 'incidents' && open_incidents > 0 && (
                  <span
                    className={cn(
                      'text-small font-semibold text-ink-soft group-aria-[current=page]:text-brand-strong',
                      collapsed ? 'absolute top-0 right-1' : 'ml-auto',
                    )}
                  >
                    <span aria-hidden>{open_incidents}</span>
                    <span className="sr-only">, {ca.nav.pendingDecisions(open_incidents)}</span>
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto flex flex-col gap-0.5">
        <PaletteMenu side="top">
          <button
            type="button"
            title="Colors de la pantalla, també per a daltonisme"
            className={cn(item, 'shrink-0 text-ink-soft hover:bg-page')}
          >
            <Palette className="size-4.5 shrink-0" aria-hidden />
            <span className={cn(collapsed && 'sr-only')}>Colors</span>
          </button>
        </PaletteMenu>
      <button
        type="button"
        aria-expanded={!collapsed}
        title={collapsed ? toggleLabel : undefined}
        onClick={toggle}
        className={cn(item, 'shrink-0 text-ink-soft hover:bg-page')}
      >
        <Toggle className="size-4.5 shrink-0" aria-hidden />
        <span className={cn(collapsed && 'sr-only')}>{toggleLabel}</span>
      </button>
        <button
          type="button"
          title={collapsed ? 'Sortir de la sessió' : undefined}
          onClick={() => {
            closeOpenEntries()
            void navigate('/entrar')
          }}
          className={cn(item, 'shrink-0 text-ink-soft hover:bg-page')}
        >
          <LogOut className="size-4.5 shrink-0" aria-hidden />
          <span className={cn(collapsed && 'sr-only')}>Sortir de la sessió</span>
        </button>
        {!collapsed && (
          <img
            src={`${import.meta.env.BASE_URL}logo-sant-pau.jpg`}
            alt="Hospital de la Santa Creu i Sant Pau"
            className="mt-3 w-full px-2 mix-blend-multiply"
          />
        )}
      </div>
    </div>
  )
}
