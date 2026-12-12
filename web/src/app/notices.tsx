import { Bell } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { PendingMessages } from '@/api/contract'
import { useIncidents } from '@/api/incidents'
import { usePendingMessages } from '@/api/messages'
import { ErrorState, LoadingState } from '@/components/data-states'
import { StatusTag, UrgencyTag } from '@/components/status-tag'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ca } from '@/i18n/ca'
import { useCan } from './session'

/** Imprevistos oberts i missatges dels participants, segons el que pot veure cada rol. */
export function Notices() {
  const can = useCan()
  const [open, setOpen] = useState(false)
  const seesIncidents = can('view:incidents')
  const seesMessages = can('messages:view')
  const incidents = useIncidents({ enabled: seesIncidents })
  const messages = usePendingMessages({ enabled: seesMessages })

  const queries = [...(seesIncidents ? [incidents] : []), ...(seesMessages ? [messages] : [])]
  const failed = queries.find((query) => query.isError && query.data === undefined)
  const total = (incidents.data?.length ?? 0) + (messages.data?.length ?? 0)
  const close = () => setOpen(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={ca.notices.open(total)}
        className="relative grid size-9 shrink-0 place-items-center rounded-control hover:bg-page"
      >
        <Bell className="size-5" aria-hidden />
        {total > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-brand-action px-1 text-[0.6875rem] leading-none font-semibold text-white"
          >
            {total}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-100" aria-label={ca.notices.title}>
        <h2 className="mb-2 text-section">{ca.notices.title}</h2>
        {failed ? (
          <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
        ) : queries.some((query) => query.data === undefined) ? (
          <LoadingState />
        ) : total === 0 ? (
          <p className="text-ink-soft">{ca.notices.empty}</p>
        ) : (
          <ul className="divide-y divide-line">
            {/* Una anotació greu no pot quedar sota la llista d'imprevistos. */}
            {messages.data?.filter((item) => item.severe).map((item) => (
              <MessageRow key={item.participant_id} pending={item} onOpen={close} />
            ))}
            {incidents.data?.map((incident) => (
              <li key={incident.id}>
                <Link to={`/imprevistos/${incident.id}`} onClick={close} className={rowClass}>
                  <UrgencyTag incident={incident} />
                  <span className="mt-1 block text-item">{incident.title}</span>
                </Link>
              </li>
            ))}
            {messages.data?.filter((item) => !item.severe).map((item) => (
              <MessageRow key={item.participant_id} pending={item} onOpen={close} />
            ))}
          </ul>
        )}
        {seesIncidents && (incidents.data?.length ?? 0) > 0 && (
          <Link
            to="/imprevistos"
            onClick={close}
            className="mt-2 inline-block rounded-block text-item text-brand-action hover:text-brand-strong"
          >
            {ca.notices.all}
          </Link>
        )}
      </PopoverContent>
    </Popover>
  )
}

const rowClass = 'block rounded-block py-3 hover:text-brand-strong'

function MessageRow({ pending, onOpen }: { pending: PendingMessages; onOpen: () => void }) {
  return (
    <li>
      <Link to={`/participants/${pending.participant_id}?vista=missatges`} onClick={onOpen} className={rowClass}>
        <StatusTag tone={pending.severe ? 'critical' : 'info'}>
          {pending.severe ? ca.messages.severity.severe : ca.participant.tabs.messages}
        </StatusTag>
        <span className="mt-1 block text-item">
          {ca.notices.messages(pending.participant_id, pending.diary, pending.questions, pending.shared)}
        </span>
      </Link>
    </li>
  )
}
