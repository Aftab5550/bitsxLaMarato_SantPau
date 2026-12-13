import { CalendarClock, Check, CircleCheck, CircleX, Clock, MessageSquare, Search, type LucideIcon } from 'lucide-react'
import type { PortalVisitState } from '@/api/portal-contract'

/** Els mateixos colors i icones a les llistes i al calendari. */
export const STATES: Record<PortalVisitState, { icon: LucideIcon; className: string }> = {
  to_confirm: { icon: Clock, className: 'bg-warning-bg text-warning' },
  confirmed: { icon: Check, className: 'bg-brand-soft text-brand-strong' },
  under_review: { icon: Search, className: 'bg-info-bg text-info' },
  change_requested: { icon: MessageSquare, className: 'bg-pending-bg text-pending' },
  in_progress: { icon: CalendarClock, className: 'bg-info-bg text-info' },
  done: { icon: CircleCheck, className: 'bg-unavailable text-ink-soft' },
  cancelled: { icon: CircleX, className: 'bg-critical-bg text-critical' },
}
