import { CalendarCheck, CalendarClock, CalendarRange, ClipboardCheck, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useAgenda } from '@/api/agenda'
import { useSections } from '@/api/capacity'
import { useActivityNames } from '@/api/studies'
import { useSession } from '@/app/session'
import { addDays, dayOf, formatTimeRange } from '@/lib/dates'
import { patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

type Tone = 'critical' | 'warning' | 'info' | 'ok'
const TONES: Record<Tone, string> = {
  critical: 'text-critical',
  warning: 'text-warning',
  info: 'text-info',
  ok: 'text-brand-action',
}

/** Només el necessari per al responsable metge: la seva àrea (els seus grups de recursos). */
export function ResponsibleOverview() {
  const { now, user } = useSession()
  const today = dayOf(now)
  const agenda = useAgenda({ from: today, to: addDays(today, 6) })
  const sections = useSections()
  const activity = useActivityNames()
  const data = agenda.data
  const mine = new Set(data?.resources.filter((item) => user.groups.includes(item.group)).map((item) => item.id))
  const items = (data?.appointments ?? []).filter(
    (item) => item.status !== 'cancelled' && item.resource_ids.some((id) => mine.has(id)),
  )
  const resourceName = (id: string) => data?.resources.find((item) => item.id === id)?.name ?? id
  const todays = items.filter((item) => dayOf(item.start) === today)
  const done = todays.filter((item) => item.status === 'done').length
  const conflicts = items.filter((item) => item.conflict).length
  const toValidate = items.filter((item) => item.status === 'done' && !item.validated).length
  const section = sections.data?.find((item) => user.groups.includes(item.group))
  const next = todays.filter((item) => item.status !== 'done' && item.end >= now).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3)

  return (
    <section aria-labelledby="resp-resum" className="mb-4">
      <h2 id="resp-resum" className="mb-2 text-section">
        La teva àrea d’un cop d’ull
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <Kpi to="/agenda" icon={CalendarCheck} tone="ok" value={`${done}/${todays.length}`} name="Cites d’avui fetes" />
        <Kpi to="/agenda?vista=setmana" icon={CalendarRange} tone="info" value={items.length} name="Cites aquesta setmana" />
        <Kpi to="/imprevistos" icon={TriangleAlert} tone={conflicts > 0 ? 'critical' : 'ok'} value={conflicts} name="Cites en conflicte" />
        <Kpi to="/agenda" icon={ClipboardCheck} tone={toValidate > 0 ? 'warning' : 'ok'} value={toValidate} name="Fetes per validar" />
        <Kpi
          to="/capacitat"
          icon={CalendarClock}
          tone={section?.next_month === 'missing' ? 'warning' : 'ok'}
          value={section ? (section.next_month === 'ok' ? 'Al dia' : 'Falta') : '—'}
          name="Calendari del mes vinent"
        />
      </ul>
      <div className="mt-3 rounded-panel border border-line bg-surface">
        <h3 className="border-b border-line px-4 py-2 text-item font-semibold">Properes cites d’avui</h3>
        {next.length === 0 ? (
          <p className="px-4 py-3 text-small text-ink-soft">No en queden més per avui.</p>
        ) : (
          <ul className="divide-y divide-line">
            {next.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2 text-small">
                <span className="w-28 shrink-0 font-semibold">{formatTimeRange(item.start, item.end)}</span>
                <span className="font-semibold">{patientLabel(item.participant_id)}</span>
                <span>{activity(item.study_id, item.activity_id)}</span>
                <span className="text-ink-soft">{item.resource_ids.filter((id) => mine.has(id)).map(resourceName).join(', ')}</span>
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
