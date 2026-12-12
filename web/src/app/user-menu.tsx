import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { API_MODE } from '@/api/config'
import { useLogin, useResetDemo, useRunScenario } from '@/api/session'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ca } from '@/i18n/ca'
import { formatTime } from '@/lib/dates'
import { DEMO_USERS } from './demo-users'
import { homeFor } from './navigation'
import { useCan, useSession } from './session'

export function UserMenu() {
  const { user } = useSession()
  const identity = (
    <>
      <span className="block max-w-60 truncate text-item">{user.display_name}</span>
      <span className="block text-small text-ink-soft">{ca.header.loggedIn(formatTime(user.logged_in_at))}</span>
    </>
  )
  return API_MODE === 'mock' ? <DemoMenu>{identity}</DemoMenu> : <div>{identity}</div>
}

/** Panell de la demo, separat de la feina diària. No existeix amb l'API real. */
function DemoMenu({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { user } = useSession()
  const can = useCan()
  const login = useLogin()
  const reset = useResetDemo()
  const scenario = useRunScenario()
  const failed = login.isError || reset.isError || scenario.isError

  const simulate = (id: 'E01' | 'E05') =>
    scenario.mutate(id, {
      onSuccess: (incident) => {
        if (can('view:incidents')) void navigate(`/imprevistos/${incident.id}`)
      },
    })

  return (
    <div className="relative">
      <DropdownMenu>
        <DropdownMenuTrigger className="-mx-2 rounded-control px-2 py-0.5 text-left hover:bg-page">
          {children}
          <span className="sr-only">, {ca.header.userMenu}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel>{ca.demo.title}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => simulate('E01')}>{ca.demo.simulateE01}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => simulate('E05')}>{ca.demo.simulateE05}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => reset.mutate(undefined, { onSuccess: () => void navigate(homeFor(user)) })}>
            {ca.demo.reset}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{ca.demo.switchRole}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={user.id}
            onValueChange={(id) => login.mutate(id, { onSuccess: (session) => void navigate(homeFor(session.user)) })}
          >
            {DEMO_USERS.map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id}>
                {item.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {failed && (
        <p
          role="alert"
          className="absolute top-full right-0 z-40 mt-3 w-64 rounded-control border border-critical bg-surface px-3 py-2 text-small text-critical"
        >
          {ca.demo.failed}
        </p>
      )}
    </div>
  )
}
