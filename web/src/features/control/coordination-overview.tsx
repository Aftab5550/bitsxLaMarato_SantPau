import { CalendarCheck, CalendarX2, MessageSquareWarning, TriangleAlert, UserRoundX, CircleHelp, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useAgenda } from '@/api/agenda'
import { useIncidents } from '@/api/incidents'
import { useParticipants } from '@/api/participants'
import { useActivityNames } from '@/api/studies'
import { useSession } from '@/app/session'
import { cancelReviews } from '@/features/capacity/equipment-groups'
import { addDays, dayOf, formatDayMonthShort, formatTimeRange, formatWeekday } from '@/lib/dates'
import { useStore } from '@/lib/demo-store'
import { patientLabel, withPatientNames } from '@/lib/patients'
import { cn } from '@/lib/utils'

type Tone = 'critical' | 'warning' | 'info' | 'ok'
const TONES: Record<Tone, string> = {
  critical: 'text-critical',
  warning: 'text-warning',
  info: 'text-info',
  ok: 'text-brand-action',
}

/** El que el coordinador ha de saber d'un cop d'ull: estat d'avui i el que demana acció. */
export function CoordinationOverview() {
  const { now } = useSession()
  const today = dayOf(now)
  const agenda = useAgenda({ from: today, to: addDays(today, 6) })
  const patients = useParticipants()
  const incidents = useIncidents()
  const reviews = useStore(cancelReviews)
  const activity = useActivityNames()
  const items = agenda.data?.appointments ?? []

  const todays = items.filter((item) => item.status !== 'cancelled' && dayOf(item.start) === today)
  const done = todays.filter((item) => item.status === 'done').length
  const conflicts = items.filter((item) => item.conflict && item.status !== 'cancelled')
  // Cada petició compta un cop, encara que afecti més d'una cita o sigui d'un altre mes.
  const requests = (incidents.data ?? []).filter(
    (item) => item.type === 'participant_request' && !['resolved', 'rejected'].includes(item.status),
  )
  const proposed = items.filter((item) => item.status === 'proposed')
  const cancelled = items.filter((item) => item.status === 'cancelled' && !reviews[item.id])
  const affected = (patients.data ?? []).filter((item) => item.situation !== 'ok')
  const unreviewed = (patients.data ?? []).filter((item) => !item.reviewed).length

  const describe = (item: (typeof items)[number]) => ({
    who: patientLabel(item.participant_id),
    what: activity(item.study_id, item.activity_id),
    when: `${formatWeekday(item.start)} ${formatDayMonthShort(item.start)}, ${formatTimeRange(item.start, item.end)}`,
  })
  const priorities = [
    ...conflicts.map((item) => ({
      key: `c-${item.id}`, tone: 'critical' as const, label: 'En conflicte', to: '/imprevistos', ...describe(item),
    })),
    ...cancelled.map((item) => ({
      key: `x-${item.id}`, tone: 'warning' as const, label: 'Anul·lada: cal revisar-la', to: '/capacitat', ...describe(item),
    })),
    ...requests.map((item) => ({
      key: `r-${item.id}`, tone: 'info' as const, label: 'Petició del pacient', to: `/imprevistos/${item.id}`,
      who: withPatientNames(item.title), what: '', when: item.detail,
    })),
  ].slice(0, 8)

  return (
    <section aria-labelledby="coord-resum" className="mb-4">
      <h2 id="coord-resum" className="mb-2 text-section">
        L’important d’un cop d’ull
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <Kpi to="/agenda" icon={CalendarCheck} tone="ok" value={`${done}/${todays.length}`} name="Cites d’avui fetes" />
        <Kpi to="/imprevistos" icon={TriangleAlert} tone={conflicts.length > 0 ? 'critical' : 'ok'} value={conflicts.length} name="Cites en conflicte" />
        <Kpi to="/capacitat" icon={CalendarX2} tone={cancelled.length > 0 ? 'warning' : 'ok'} value={cancelled.length} name="Anul·lacions per revisar" />
        <Kpi to="/imprevistos" icon={MessageSquareWarning} tone={requests.length > 0 ? 'info' : 'ok'} value={requests.length} name="Peticions de canvi" />
        <Kpi to="/agenda" icon={CircleHelp} tone={proposed.length > 0 ? 'info' : 'ok'} value={proposed.length} name="Cites per confirmar" />
        <Kpi to="/participants" icon={UserRoundX} tone={affected.length > 0 ? 'warning' : 'ok'} value={affected.length} name="Pacients afectats" />
      </ul>
      <div className="mt-3 rounded-panel border border-line bg-surface">
        <h3 className="border-b border-line px-4 py-2 text-item font-semibold">
          Cal actuar
          <span className="ml-2 text-small font-normal text-ink-soft">
            {unreviewed > 0 ? `${unreviewed} pacients encara sense revisar` : 'Tots els pacients revisats'}
          </span>
        </h3>
        {priorities.length === 0 ? (
          <p className="px-4 py-3 text-small text-ink-soft">Res urgent ara mateix.</p>
        ) : (
          <ul className="divide-y divide-line">
            {priorities.map(({ key, tone, label, to, who, what, when }) => (
              <li key={key}>
                <Link to={to} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2 text-small hover:bg-page">
                  <span className={cn('w-44 shrink-0 font-semibold', TONES[tone])}>{label}</span>
                  <span className="font-semibold">{who}</span>
                  {what && <span>{what}</span>}
                  <span className="text-ink-soft">{when}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function Kpi({ to, icon: Icon, value, name, tone }: { to: string; icon: LucideIcon; value: string | number; name: string; tone: Tone }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 hover:border-brand">
        <Icon className={cn('size-8 shrink-0', TONES[tone])} strokeWidth={1.75} aria-hidden />
        <span>
          <span className="block text-[30px] leading-8 font-bold">{value}</span>
          <span className="block text-small text-ink-soft">{name}</span>
        </span>
      </Link>
    </li>
  )
}
