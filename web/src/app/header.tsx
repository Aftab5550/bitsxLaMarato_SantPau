import { Clock, Network } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { formatDayMonth } from '@/lib/dates'
import { AlertSymbols } from './alert-symbols'
import { Notices } from './notices'
import { SearchBox } from './search-box'
import { useCan, useSession } from './session'
import { StudySelect } from './study-select'
import { UserMenu } from './user-menu'

export function Header() {
  const { now } = useSession()
  const can = useCan()
  const location = useLocation()
  return (
    <header className="flex shrink-0 flex-col border-b border-line px-8 print:hidden">
      <div className="flex h-15 items-center gap-4">
      <StudySelect />
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <Link
          to="/mapa"
          state={{ from: location.pathname.startsWith('/mapa') ? (location.state as { from?: string } | null)?.from : location.pathname + location.search }}
          title="Mapa de funcionalitats: seccions, rols i dependències de la web"
          className="flex h-11 items-center gap-1.5 rounded-control border-2 border-line bg-surface px-2 text-ink-soft hover:border-brand hover:text-brand-strong hover:shadow-md"
        >
          <Network className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="text-mini leading-tight font-semibold">Mapa de<br />funcionalitats</span>
        </Link>
        <AlertSymbols />
        <p className="flex items-center gap-2 text-small font-semibold text-warning">
          <Clock className="size-4" strokeWidth={2.25} aria-hidden />
          {`${formatDayMonth(now)} de ${now.slice(0, 4)}`}
        </p>
        {/* Qui té Xat hi veu els missatges dels pacients. El professional no en té: conserva els avisos. */}
        {can('messages:view') && !can('view:chat') && <Notices />}
        <UserMenu />
      </div>
      </div>
      {/* Cercador sota la persona connectada: a la fila de dalt ja no hi cap. */}
      <div className="-mt-1 flex justify-end pb-2">
        <div className="w-90 rounded-control border border-line pl-2">
          <SearchBox />
        </div>
      </div>
    </header>
  )
}
