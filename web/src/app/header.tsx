import { Clock } from 'lucide-react'
import { ca } from '@/i18n/ca'
import { formatDayFull, formatTime } from '@/lib/dates'
import { Notices } from './notices'
import { SearchBox } from './search-box'
import { useSession } from './session'
import { StudySelect } from './study-select'
import { UserMenu } from './user-menu'

export function Header() {
  const { now } = useSession()
  return (
    <header className="flex h-15 shrink-0 items-center gap-6 border-b border-line px-8 print:hidden">
      <StudySelect />
      <SearchBox />
      <div className="ml-auto flex shrink-0 items-center gap-4">
        <p className="flex items-center gap-2 text-small font-semibold text-warning">
          <Clock className="size-4" strokeWidth={2.25} aria-hidden />
          {ca.header.simulatedDate(`${formatDayFull(now)}, ${formatTime(now)}`)}
        </p>
        <Notices />
        <UserMenu />
      </div>
    </header>
  )
}
