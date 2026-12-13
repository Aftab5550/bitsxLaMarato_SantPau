import {
  Calendar, CalendarCheck, ChevronDown, ChevronRight, ClipboardList, FileText, Gauge, History, Stethoscope, TriangleAlert,
  Users, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Role } from '@/api/contract'
import type { View } from '@/app/permissions'
import { useCan, useSession } from '@/app/session'
import { Checkbox } from '@/components/ui/checkbox'
import { addDays, dayOf, formatDayFull, formatDayMonthShort, formatWeekday, isoWeekday } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { cn } from '@/lib/utils'

/** Passos que es fan cada dia, amb l'apartat del menú on es fan. */
interface Step {
  id: string
  title: string
  detail: string
  to: string
  view: View
  icon: LucideIcon
}

const step = (id: string, title: string, detail: string, to: string, view: View, icon: LucideIcon): Step => ({
  id, title, detail, to, view, icon,
})

/** Tasques de cada perfil d'usuari. */
const STEPS_BY_ROLE: Partial<Record<Role, Step[]>> = {
  coordinacio: [
    step('imprevistos', 'Revisar els imprevistos oberts', 'Decidir les alternatives pendents.', '/imprevistos', 'incidents', TriangleAlert),
    step('agenda', 'Revisar l’agenda del dia', 'Comprovar les visites i els espais reservats.', '/agenda', 'agenda', Calendar),
    step('arribades', 'Confirmar els pacients que vénen avui', 'Mirar qui arriba i a quina hora.', '/agenda?vista=setmana', 'agenda', CalendarCheck),
    step('registre', 'Registrar les visites fetes', 'Al registre clínic de cada pacient.', '/participants', 'participants', ClipboardList),
    step('resultats', 'Revisar resultats i documents', 'Obrir els informes que ja han arribat.', '/participants', 'participants', FileText),
    step('capacitat', 'Comprovar la capacitat dels equips', 'PET 1, RM 1 i pacients sense espai.', '/capacitat', 'capacity', Gauge),
    step('metges', 'Revisar la càrrega dels metges', 'Baixes i pacients per reassignar.', '/metges', 'doctors', Stethoscope),
    step('canvis', 'Revisar el registre de canvis', 'Tot el que s’ha mogut avui.', '/registre', 'audit', History),
  ],
  responsable_seccio: [
    step('agenda-seccio', 'Revisar l’agenda de la secció', 'Visites i espais de la vostra secció.', '/agenda', 'agenda', Calendar),
    step('disponibilitat', 'Actualitzar la disponibilitat', 'Calendari i horari de la secció.', '/capacitat', 'capacity', Gauge),
    step('imprevistos-seccio', 'Revisar els imprevistos de la secció', 'Avisar coordinació si cal.', '/imprevistos', 'incidents', TriangleAlert),
    step('pacients-seccio', 'Revisar el progrés dels pacients', 'Proves fetes i pendents.', '/participants', 'participants', Users),
    step('canvis-seccio', 'Revisar el registre de canvis', 'Canvis que afecten la secció.', '/registre', 'audit', History),
  ],
  direccio: [
    step('decisions', 'Revisar els imprevistos i les decisions', 'Què s’ha decidit i què queda obert.', '/imprevistos', 'incidents', TriangleAlert),
    step('metges-dir', 'Revisar baixes i càrrega dels metges', 'Reorganitzar si algú està de baixa.', '/metges', 'doctors', Stethoscope),
    step('capacitat-dir', 'Revisar la capacitat dels equips', 'Ocupació de PET 1 i RM 1.', '/capacitat', 'capacity', Gauge),
    step('estudis-dir', 'Revisar el progrés dels estudis', 'Pacients per fase i estudi.', '/estudis', 'studies', FileText),
    step('canvis-dir', 'Revisar el registre de canvis', 'Canvis rellevants del dia.', '/registre', 'audit', History),
  ],
}

interface Done {
  day: string
  step: string
  time: string
}

/** Dies laborables anteriors que es miren per trobar tasques pendents. */
const LOOKBACK_DAYS = 5

/** Històric d'exemple dels dies laborables anteriors: alguns passos van quedar sense fer. */
function demoHistory(until: string): Done[] {
  const steps = Object.values(STEPS_BY_ROLE).flat()
  return previousWorkdays(until, LOOKBACK_DAYS).flatMap((day) => {
    const seed = Number(day.replaceAll('-', ''))
    return steps.flatMap((item, position) => {
      if ((seed + position * 7) % 9 === 0 || (position % 4 === 3 && (seed + position) % 3 === 0)) return []
      const minutes = 8 * 60 + 20 + position * 25 + (seed % 15)
      const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
      return [{ day, step: item.id, time }]
    })
  })
}

const doneStore = createStore<Done[] | null>(null)

const clock = () => {
  const date = new Date()
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** Dies laborables anteriors a avui, del més recent al més antic. */
function previousWorkdays(today: string, count: number): string[] {
  const days: string[] = []
  let day = addDays(today, -1)
  while (days.length < count) {
    if (isoWeekday(day) <= 5) days.push(day)
    day = addDays(day, -1)
  }
  return days
}

export function ControlGuide() {
  const { now, user } = useSession()
  const can = useCan()
  const today = dayOf(now)
  // En entrar, els passos estan plegats: es despleguen quan es volen veure.
  const [open, setOpen] = useState(false)
  const stored = useStore(doneStore)
  const done = stored ?? demoHistory(today)
  const steps = (STEPS_BY_ROLE[user.role] ?? []).filter((item) => can(`view:${item.view}`))
  const isDone = (day: string, id: string) => done.find((item) => item.day === day && item.step === id)
  const previous = previousWorkdays(today, LOOKBACK_DAYS)
  const pendingOf = (id: string) => previous.filter((day) => !isDone(day, id)).reverse()
  const count = steps.filter((item) => isDone(today, item.id)).length
  const pendingTotal = steps.reduce((total, item) => total + pendingOf(item.id).length, 0)

  const mark = (day: string, id: string, checked: boolean) =>
    doneStore.set((current) => {
      const list = (current ?? demoHistory(today)).filter((item) => !(item.day === day && item.step === id))
      return checked ? [...list, { day, step: id, time: clock() }] : list
    })

  if (steps.length === 0) return null

  return (
    <section aria-labelledby="passos-avui" className="rounded-panel border border-line bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="llista-passos"
        onClick={() => setOpen(!open)}
        className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2.5">
          <ChevronDown className={cn('size-5 text-ink-soft transition-transform', !open && '-rotate-90')} aria-hidden />
          <span>
            <span id="passos-avui" className="block text-section">
              Els teus passos d’avui
            </span>
            <span className="block text-small text-ink-soft">
              {formatDayFull(today)}. {open ? 'Marca cada pas quan l’acabis.' : 'Toca per veure’ls.'}
            </span>
          </span>
        </span>
        <span className="flex items-center gap-4">
          {pendingTotal > 0 && (
            <span className="rounded-full bg-warning-bg px-2.5 py-0.5 text-small font-semibold text-warning">
              {pendingTotal} pendents de dies anteriors
            </span>
          )}
          <span className="min-w-40">
            <span className="block text-right text-small font-semibold text-brand-strong">
              {count} de {steps.length} fets avui
            </span>
            <span className="mt-1 block h-2 overflow-hidden rounded-full bg-unavailable">
              <span className="block h-full bg-brand transition-all" style={{ width: `${(count / steps.length) * 100}%` }} />
            </span>
          </span>
        </span>
      </button>
      {open && (
        <ol id="llista-passos" className="border-t border-line">
          {steps.map((item, index) => {
            const entry = isDone(today, item.id)
            const pending = pendingOf(item.id)
            const Icon = item.icon
            return (
              <li
                key={item.id}
                className={cn('flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0', entry && 'bg-brand-soft/60')}
              >
                <Checkbox
                  id={`pas-${item.id}`}
                  checked={entry !== undefined}
                  onCheckedChange={(value) => mark(today, item.id, value === true)}
                  aria-label={item.title}
                />
                <span className="w-5 text-small text-ink-soft">{index + 1}.</span>
                <Icon className="size-4 shrink-0 text-ink-soft" aria-hidden />
                <label htmlFor={`pas-${item.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <span className={cn('block text-item', entry && 'text-ink-soft line-through')}>{item.title}</span>
                  <span className="block text-small text-ink-soft">
                    {entry ? `Fet avui a les ${entry.time.replace(':', '.')}` : item.detail}
                  </span>
                </label>
                <div className="flex max-w-80 flex-wrap items-center justify-end gap-1">
                  {pending.length === 0 ? (
                    <span className="text-small text-ink-soft">Res pendent d’altres dies</span>
                  ) : (
                    <>
                      <span className="text-small font-semibold text-warning">Pendent de:</span>
                      {pending.map((day) => (
                        <button
                          key={day}
                          type="button"
                          title="Marcar com a fet"
                          onClick={() => mark(day, item.id, true)}
                          className="rounded-full border border-warning bg-warning-bg px-2 py-0.5 text-small text-warning hover:bg-surface"
                        >
                          {formatWeekday(day)} {formatDayMonthShort(day)}
                        </button>
                      ))}
                    </>
                  )}
                </div>
                <Link
                  to={item.to}
                  className="flex shrink-0 items-center gap-1 rounded-control border border-line px-2.5 py-1 text-small hover:border-brand"
                >
                  Anar-hi
                  <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
