import { Check, Clock, Gauge, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { IncidentSummary } from '@/api/contract'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'

export type Tone = 'critical' | 'preventive' | 'info' | 'pending' | 'confirmed' | 'neutral'

const TONES: Record<Tone, { icon: LucideIcon; className: string }> = {
  critical: { icon: TriangleAlert, className: 'bg-critical-bg text-critical' },
  preventive: { icon: Gauge, className: 'bg-warning-bg text-warning' },
  info: { icon: Info, className: 'bg-info-bg text-info' },
  pending: { icon: Clock, className: 'bg-pending-bg text-pending' },
  confirmed: { icon: Check, className: 'bg-brand-soft text-brand-strong' },
  neutral: { icon: Clock, className: 'bg-unavailable text-ink-soft' },
}

/** Estat amb icona i text: mai només color. */
export function StatusTag({ tone, children, className }: { tone: Tone; children: string; className?: string }) {
  const { icon: Icon, className: toneClass } = TONES[tone]
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-[5px] rounded-block px-2 text-small font-semibold whitespace-nowrap',
        toneClass,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
      {children}
    </span>
  )
}

const URGENCY_TONE: Record<IncidentSummary['urgency'], Tone> = {
  critical: 'critical',
  conflict: 'critical',
  pending_validation: 'pending',
  operational: 'preventive',
  preventive: 'preventive',
  info: 'info',
}

export function UrgencyTag({ incident }: { incident: Pick<IncidentSummary, 'urgency' | 'type'> }) {
  const label = incident.type === 'participant_request' ? ca.urgency.request : ca.urgency[incident.urgency]
  return <StatusTag tone={URGENCY_TONE[incident.urgency]}>{label}</StatusTag>
}
