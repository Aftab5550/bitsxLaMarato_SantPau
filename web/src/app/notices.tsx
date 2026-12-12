import { Bell } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useIncidents } from '@/api/incidents'
import { QueryView } from '@/components/data-states'
import { UrgencyTag } from '@/components/status-tag'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ca } from '@/i18n/ca'
import { useCan } from './session'

export function Notices() {
  const can = useCan()
  const [open, setOpen] = useState(false)
  const allowed = can('view:incidents')
  const incidents = useIncidents({ enabled: allowed })
  const empty = <p className="text-ink-soft">{ca.notices.empty}</p>
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={ca.notices.open(incidents.data?.length ?? 0)}
        className="grid size-9 shrink-0 place-items-center rounded-control hover:bg-page"
      >
        <Bell className="size-5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-100" aria-label={ca.notices.title}>
        <h2 className="mb-2 text-section">{ca.notices.title}</h2>
        {allowed ? (
          <QueryView query={incidents} isEmpty={(list) => list.length === 0} empty={empty}>
            {(list) => (
              <>
                <ul className="divide-y divide-line">
                  {list.map((incident) => (
                    <li key={incident.id}>
                      <Link
                        to={`/imprevistos/${incident.id}`}
                        onClick={() => setOpen(false)}
                        className="block rounded-block py-3 hover:text-brand-strong"
                      >
                        <UrgencyTag incident={incident} />
                        <span className="mt-1 block text-item">{incident.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link
                  to="/imprevistos"
                  onClick={() => setOpen(false)}
                  className="mt-2 inline-block rounded-block text-item text-brand-action hover:text-brand-strong"
                >
                  {ca.notices.all}
                </Link>
              </>
            )}
          </QueryView>
        ) : (
          empty
        )}
      </PopoverContent>
    </Popover>
  )
}
