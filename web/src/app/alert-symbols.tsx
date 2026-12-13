import { History, Stethoscope, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useAudit } from '@/api/audit'
import { checksStore, okOf } from '@/features/control/changes-screen'
import { doctorsStore } from '@/features/doctors/doctors-screen'
import { useStore } from '@/lib/demo-store'
import { cn } from '@/lib/utils'
import { useCan, useSession } from './session'

const TONES = {
  critical: 'border-critical bg-critical-bg text-critical',
  warning: 'border-warning bg-warning-bg text-warning',
  info: 'border-info bg-info-bg text-info',
  neutral: 'border-line bg-surface text-ink-soft',
}

/** Avisos de dalt de tot, a totes les pantalles: imprevistos, metges de baixa i canvis per comprovar. */
export function AlertSymbols() {
  const { open_incidents, user } = useSession()
  const can = useCan()
  const onLeave = useStore(doctorsStore).filter((doctor) => doctor.leave !== null)
  const audit = useAudit({}, { enabled: can('view:audit') })
  const ok = okOf(useStore(checksStore), user.display_name)
  const pendingChanges = (audit.data ?? []).filter((entry) => !ok.has(entry.id)).length
  return (
    <ul aria-label="Avisos" className="flex shrink-0 items-center gap-1.5">
      {can('view:incidents') && (
        <Symbol to="/imprevistos" icon={TriangleAlert} name="Imprevistos" count={open_incidents} tone={open_incidents > 0 ? 'critical' : 'neutral'} />
      )}
      {can('view:doctors') && onLeave.length > 0 && (
        <Symbol
          to="/metges"
          icon={Stethoscope}
          name="Metges baixa"
          hint={onLeave.map((doctor) => doctor.name).join(', ')}
          count={onLeave.length}
          tone="warning"
        />
      )}
      {can('view:audit') && (
        <Symbol to="/canvis" icon={History} name="Canvis" count={pendingChanges} tone={pendingChanges > 0 ? 'info' : 'neutral'} />
      )}
    </ul>
  )
}

/** Símbol gran amb el número i el nom; en passar el ratolí també surt el nom complet. */
function Symbol({ to, icon: Icon, name, hint, count, tone }: {
  to: string
  icon: LucideIcon
  name: string
  hint?: string
  count: number
  tone: keyof typeof TONES
}) {
  return (
    <li>
      <Link
        to={to}
        title={hint ? `${name}: ${hint}` : name}
        aria-label={`${name}: ${count}`}
        className={cn('flex h-11 items-center gap-1.5 rounded-control border-2 px-2 hover:shadow-md', TONES[tone])}
      >
        <Icon className="size-6 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="text-[22px] leading-none font-bold">{count}</span>
        <span className="text-mini leading-tight font-semibold">{name}</span>
      </Link>
    </li>
  )
}
