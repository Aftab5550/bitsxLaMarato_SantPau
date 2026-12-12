import { formatTime } from '@/lib/dates'
import { PERSON_OF } from './demo-users'
import { useSession } from './session'

/** Sempre visible: persona que ha entrat, rol i hora d'entrada. Sense canvi de rol ni simulacions. */
export function UserMenu() {
  const { user } = useSession()
  return (
    <div className="text-right">
      <span className="block max-w-72 truncate text-item font-semibold">{PERSON_OF[user.id] ?? user.display_name}</span>
      <span className="block text-small text-ink-soft">
        {user.display_name} · entrada a les {formatTime(user.logged_in_at)}
      </span>
    </div>
  )
}
