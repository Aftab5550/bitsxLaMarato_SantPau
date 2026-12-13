import { withPatientNames } from '@/lib/patients'
import { Link } from 'react-router'
import { useRemind } from '@/api/incidents'
import type { IncidentSummary } from '@/api/contract'
import { useCan } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { StatusTag, UrgencyTag } from '@/components/status-tag'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { formatTime } from '@/lib/dates'

interface ReminderActionProps {
  incident: IncidentSummary
  variant: ButtonVariant
  className?: string
}

export function ReminderAction({ incident, variant, className }: ReminderActionProps) {
  const remind = useRemind(incident.id)
  if (incident.reminder) {
    return <StatusTag tone="confirmed">{ca.incidents.reminded(formatTime(incident.reminder.at))}</StatusTag>
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant={variant} className={className} disabled={remind.isPending} onClick={() => remind.mutate()}>
        {ca.incidents.action.send_reminder}
      </Button>
      <ActionError error={remind.error} />
    </div>
  )
}

/** Una sola acció per fila. Només la primera és principal: és la més urgent. */
export function IncidentRow({ incident, primary }: { incident: IncidentSummary; primary: boolean }) {
  const can = useCan()
  const decides = can('incident:decide')
  return (
    <li className="flex items-center gap-5 px-5 py-4">
      <div className="w-23 shrink-0">
        <UrgencyTag incident={incident} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-item">{withPatientNames(incident.title)}</h2>
        <p className="mt-0.5 text-small text-ink-soft">{withPatientNames(incident.detail)}</p>
      </div>
      <div className="shrink-0">
        {incident.action === 'send_reminder' && can('incident:remind') ? (
          <ReminderAction incident={incident} variant={primary ? 'primary' : 'secondary'} />
        ) : (
          <Button asChild variant={primary && decides ? 'primary' : 'secondary'}>
            <Link to={`/imprevistos/${incident.id}`}>
              {decides ? ca.incidents.action[incident.action] : ca.incidents.see}
            </Link>
          </Button>
        )}
      </div>
    </li>
  )
}

export function IncidentList({ incidents }: { incidents: IncidentSummary[] }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line">
      {incidents.map((incident, index) => (
        <IncidentRow key={incident.id} incident={incident} primary={index === 0} />
      ))}
    </ul>
  )
}
