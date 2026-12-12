import { Link } from 'react-router'
import type { AuditEntry } from '@/api/contract'
import { useCan } from '@/app/session'
import { DetailList } from '@/components/detail-list'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { formatDayFull, formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'

const text = ca.audit
const VALIDATION_TONE: Record<AuditEntry['validation'], Tone> = {
  not_needed: 'neutral',
  pending: 'pending',
  approved: 'confirmed',
  rejected: 'neutral',
}

export function AuditDetail({ entry }: { entry: AuditEntry }) {
  const can = useCan()
  return (
    <>
      <h2 className="mb-5 text-section">{entry.title}</h2>
      <DetailList
        items={[
          { label: text.detail.at, value: `${upperFirst(formatDayFull(entry.at))}, ${formatTime(entry.at)}` },
          { label: text.detail.actor, value: entry.actor },
          ...(entry.reason ? [{ label: text.detail.reason, value: entry.reason }] : []),
        ]}
      />
      {(entry.before || entry.after) && (
        // whitespace-pre-line: en una aprovació hi ha una línia per cita.
        <div className="mt-4 divide-y divide-line rounded-control border border-line bg-surface whitespace-pre-line">
          {entry.before && (
            <div className="px-3.5 py-3">
              <h3 className="text-small font-semibold text-ink-soft">{text.detail.before}</h3>
              <p className="text-ink-soft">{entry.before}</p>
            </div>
          )}
          {entry.after && (
            <div className="px-3.5 py-3">
              <h3 className="text-small font-semibold text-brand-strong">{text.detail.after}</h3>
              <p>{entry.after}</p>
            </div>
          )}
        </div>
      )}
      {entry.impact && (
        <div className="mt-5">
          <h3 className="text-small text-ink-soft">{text.detail.impact}</h3>
          <p>{entry.impact}</p>
        </div>
      )}
      <div className="mt-5">
        <h3 className="mb-1 text-small text-ink-soft">{text.detail.validation}</h3>
        <StatusTag tone={VALIDATION_TONE[entry.validation]}>{text.validation[entry.validation]}</StatusTag>
      </div>
      {entry.incident_id && can('view:incidents') && (
        <Button asChild variant="secondary" className="mt-5 w-full">
          <Link to={`/imprevistos/${entry.incident_id}`}>{text.openIncident}</Link>
        </Button>
      )}
    </>
  )
}
