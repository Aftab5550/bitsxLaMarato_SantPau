import { ChevronLeft, ChevronRight, Phone, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAgenda } from '@/api/agenda'
import { useParticipants } from '@/api/participants'
import { patientLabel } from '@/lib/patients'
import { formatDayTime } from '@/lib/dates'
import { MoveDialog } from './move-dialog'
import { NewAppointmentDialog, type NewAppointmentStart } from './new-appointment-dialog'
import type { AgendaResponse, ISODate } from '@/api/contract'
import { useActivityNames, useStudyNames } from '@/api/studies'
import { focusContent } from '@/app/focus'
import { useCan, useSession } from '@/app/session'
import { useStudyFilter } from '@/app/study-filter'
import type { AppointmentTone } from '@/components/appointment-block'
import { APPOINTMENT_ICONS } from '@/components/appointment-icons'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { FilterSelect } from '@/components/filter-select'
import { Screen, ScreenTitle } from '@/components/screen'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { ca } from '@/i18n/ca'
import { addDays, dayOf, formatDayLong, formatDayRange, formatDayShort, startOfWeek } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { AppointmentPanel } from './appointment-panel'
import { DayGrid } from './day-grid'
import {
  appointmentTone, buildRows, conflictGroups, GROUPS, visibleAppointments, type AgendaNames, type ConflictGroup,
  type Grouping,
} from './rows'
import { ResourceAvailability } from './resource-availability'
import { WeekGrid } from './week-grid'

const text = ca.agenda
const isDay = (value: string | null): value is ISODate => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && !Number.isNaN(Date.parse(value!))

/** Dia, vista, agrupació i cita triada viuen a l'adreça: es poden recarregar i enllaçar. */
export function AgendaScreen() {
  const { now, user } = useSession()
  const can = useCan()
  const { studyId } = useStudyFilter()
  const patients = useParticipants({ studyId })
  const [drop, setDrop] = useState<{ id: string; day: ISODate; time?: string; resourceIds: string[] }>()
  const [params, setParams] = useSearchParams()
  const [movedId, setMovedId] = useState<string>()
  const [adding, setAdding] = useState<NewAppointmentStart>()
  // Pacient on hi ha el ratolí: destaca les seves visites i espais mentre hi és.
  const [hovered, setHovered] = useState<string>()
  const [openedHere, setOpenedHere] = useState(false)
  const opener = useRef<Element | null>(null)
  const names: AgendaNames = { activity: useActivityNames(), study: useStudyNames() }

  const asked = params.get('dia')
  const day = isDay(asked) ? asked : dayOf(now)
  // Dues fulles: l'agenda dels pacients i la disponibilitat d'equips i sales.
  const sheet = params.get('full') === 'equips' ? 'equips' : 'pacients'
  const week = sheet === 'pacients' && params.get('vista') === 'setmana'
  const grouping = GROUPS.find((item) => item === params.get('per')) ?? 'resource'
  // Pacient triat: "tots" mostra l'agenda completa; un pacient destaca les seves cites i apaga les altres.
  const focus = params.get('pacient') ?? undefined
  const monday = startOfWeek(day)
  const agenda = useAgenda({ from: monday, to: addDays(monday, 6), studyId })

  const set = (changes: Record<string, string | undefined>) =>
    setParams((current) => {
      for (const [key, value] of Object.entries(changes)) {
        if (value === undefined) current.delete(key)
        else current.set(key, value)
      }
      return current
    })
  const select = (id: string) => {
    setMovedId(undefined)
    setOpenedHere(true)
    opener.current = document.activeElement
    set({ cita: id })
  }
  const close = () => {
    setMovedId(undefined)
    set({ cita: undefined })
    // Torna a la cita des d'on s'havia obert, si encara hi és.
    if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus()
    else focusContent()
  }

  // En canviar de dia es tanca el detall: la cita ja no es veu.
  const goTo = (date: ISODate, changes: Record<string, undefined> = {}) =>
    set({ ...changes, dia: date, cita: selected && dayOf(selected.start) === date ? selected.id : undefined })

  const appointments = agenda.data ? visibleAppointments(agenda.data, user) : []
  const selected = appointments.find((item) => item.id === params.get('cita'))
  const countOf = (date: ISODate) => appointments.filter((item) => dayOf(item.start) === date).length
  // El cap de setmana només surt si hi ha cites o si s'ha demanat.
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index)).filter(
    (date, index) => index < 5 || countOf(date) > 0 || (!week && date === day),
  )

  const content = (data: AgendaResponse) => {
    const shown = week ? appointments : appointments.filter((item) => dayOf(item.start) === day)
    const { rows, spaces } = buildRows(grouping, data, user, names.study)
    const onDropAppointment = can('appointment:move')
      ? (id: string, date: ISODate, resourceId: string | undefined, time?: string) => {
          const item = appointments.find((candidate) => candidate.id === id)
          if (!item || !['proposed', 'scheduled', 'confirmed'].includes(item.status)) return
          const target = data.resources.find((resource) => resource.id === resourceId)
          // Canvia el recurs del mateix tipus pel de la fila on s'ha deixat anar.
          const resourceIds = target
            ? item.resource_ids.map((rid) => {
                const current = data.resources.find((resource) => resource.id === rid)
                return current && current.kind === target.kind && current.group === target.group ? target.id : rid
              })
            : item.resource_ids
          setDrop({ id, day: date, time: time ?? item.start.slice(11), resourceIds })
        }
      : undefined
    const grid = {
      agenda: data, grouping, rows, spaces, names, selectedId: selected?.id, onSelect: select, focus: hovered ?? focus,
      onDropAppointment, onHoverPatient: setHovered, openSpaces: focus !== undefined,
      onAddAppointment: can('appointment:move') ? setAdding : undefined,
    }
    const dropped = drop && appointments.find((item) => item.id === drop.id)
    return (
      <>
        {/* A la setmana, els conflictes ja es veuen a la graella. */}
        {(week ? [] : conflictGroups(shown, data)).map((group) => (
          <ConflictBanner key={group.incidentId} group={group} names={names} />
        ))}
        {data.slots.length === 0 && <p className="mb-3 text-small text-ink-soft">{text.notPublished}</p>}
        {rows.length === 0 ? (
          <EmptyState title={text.empty} />
        ) : week ? (
          <WeekGrid
            {...grid}
            days={days}
            now={now}
            countOf={countOf}
            onOpenDay={(date) => goTo(date, { vista: undefined })}
          />
        ) : (
          <DayGrid {...grid} day={day} now={now} />
        )}
        {adding && (
          <NewAppointmentDialog
            key={`${adding.day}-${adding.time}-${adding.resourceId}`}
            start={adding}
            resources={data.resources}
            onClose={() => setAdding(undefined)}
            onCreated={(start) => {
              setAdding(undefined)
              set({ dia: dayOf(start) })
            }}
          />
        )}
        {dropped && drop && (
          <MoveDialog
            key={`${drop.id}-${drop.day}-${drop.time}-${drop.resourceIds.join()}`}
            open
            onOpenChange={(value) => !value && setDrop(undefined)}
            item={dropped}
            title={ca.move.title(patientLabel(dropped.participant_id), names.activity(dropped.study_id, dropped.activity_id))}
            current={formatDayTime(dropped.start)}
            resources={data.resources}
            agendaVersion={data.agenda_version}
            initial={{ day: drop.day, time: drop.time, resourceIds: drop.resourceIds }}
            onMoved={(start) => {
              setDrop(undefined)
              setMovedId(dropped.id)
              set({ dia: dayOf(start), cita: dropped.id })
            }}
          />
        )}
        {(hovered ?? focus) && (
          <p className="mt-3 shrink-0 text-small font-semibold text-brand-strong">{text.focusHint(patientLabel((hovered ?? focus)!))}</p>
        )}
        <p className="mt-3 shrink-0 text-small text-ink-soft">
          {text.dragHint} Els espais lliures porten un “+”: feu-hi clic per afegir una cita nova, presencial o telefònica.
        </p>
        <Legend
          tones={[...new Set(shown.map(appointmentTone))]}
          margin={!week && rows.some((row) => row.resource) ? data.margin_after_min : undefined}
        />
      </>
    )
  }

  return (
    <Screen
      name={ca.nav.agenda}
      fit
      panelWidth={320}
      panelLabel={text.panel.label}
      panel={
        selected &&
        agenda.data && (
          <AppointmentPanel
            key={selected.id}
            item={selected}
            resources={agenda.data.resources}
            agendaVersion={agenda.data.agenda_version}
            names={names}
            moved={movedId === selected.id}
            onMoved={(start) => {
              setMovedId(selected.id)
              set({ dia: dayOf(start) })
            }}
            takesFocus={openedHere}
            onClose={close}
          />
        )
      }
    >
      <ScreenTitle
        className="mb-4 short:mb-2"
        actions={
          <>
            <div className="flex">
              <WeekButton label={text.previousWeek} icon={ChevronLeft} onClick={() => goTo(addDays(day, -7))} />
              <WeekButton label={text.nextWeek} icon={ChevronRight} onClick={() => goTo(addDays(day, 7))} />
            </div>
            <Segmented
              label={text.view}
              value={week ? 'week' : 'day'}
              options={[
                { value: 'day', label: text.views.day },
                { value: 'week', label: text.views.week },
              ]}
              onChange={(value) =>
                value === 'week'
                  ? set({ vista: 'setmana', full: undefined })
                  : set({ vista: undefined, dia: selected ? dayOf(selected.start) : day })
              }
            />
            <FilterSelect
              label={text.patient}
              value={focus ?? 'all'}
              options={[
                { value: 'all', label: text.allPatients },
                ...(patients.data ?? []).map((item) => ({ value: item.id, label: patientLabel(item.id) })),
              ]}
              onChange={(value) => set({ pacient: value === 'all' ? undefined : value })}
            />
            <FilterSelect
              label={text.groupBy}
              value={grouping}
              options={GROUPS.map((value) => ({ value, label: text.groups[value] }))}
              onChange={(value) => set({ per: (value as Grouping) === 'resource' ? undefined : value })}
            />
          </>
        }
      >
        {text.title(week ? formatDayRange(days[0]!, days.at(-1)!) : formatDayLong(day))}
      </ScreenTitle>

      <div role="tablist" aria-label="Fulles de l’agenda" className="mb-4 flex shrink-0 gap-1 border-b border-line">
        {([['pacients', 'Pacients'], ['equips', 'Equips i sales']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={sheet === value}
            onClick={() => set({ full: value === 'equips' ? 'equips' : undefined, cita: undefined })}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 text-item font-semibold',
              sheet === value ? 'border-brand-action text-brand-strong' : 'border-transparent text-ink-soft hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {!week && (
        <nav aria-label={text.days} className="mb-4.5 flex shrink-0 gap-1.5 short:mb-3">
          {days.map((date) => (
            <button
              key={date}
              type="button"
              aria-current={date === day ? 'date' : undefined}
              onClick={() => goTo(date)}
              className={cn(
                'flex h-9.5 min-w-0 flex-1 items-center justify-center gap-2 rounded-control border border-line whitespace-nowrap hover:border-line-strong',
                date === day && 'border-brand bg-brand-soft text-brand-strong hover:border-brand',
              )}
            >
              <span className="text-item">{formatDayShort(date)}</span>
              {agenda.data && (
                <span className={cn('text-small', date !== day && 'text-ink-soft')}>{text.appointments(countOf(date))}</span>
              )}
            </button>
          ))}
        </nav>
      )}
      <QueryView query={agenda} loading={<LoadingState rows={8} />}>
        {(data) => (sheet === 'equips' ? <ResourceAvailability data={data} day={day} collapsible={false} /> : content(data))}
      </QueryView>
    </Screen>
  )
}

function WeekButton({ label, icon: Icon, onClick }: { label: string; icon: typeof ChevronLeft; onClick: () => void }) {
  return (
    <Button variant="quiet" className="px-2 text-ink-soft" aria-label={label} title={label} onClick={onClick}>
      <Icon aria-hidden />
    </Button>
  )
}

function ConflictBanner({ group, names }: { group: ConflictGroup; names: AgendaNames }) {
  const can = useCan()
  const activities = [...new Set(group.appointments.map((item) => names.activity(item.study_id, item.activity_id)))]
  return (
    <div className="mb-4.5 flex min-h-14 shrink-0 items-center gap-3.5 rounded-control bg-critical-bg px-3.5 py-2.5 text-critical short:mb-3 short:min-h-11 short:py-1">
      <TriangleAlert className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 text-item">
        {text.conflictBanner(group.appointments.length, activities.length === 1 ? activities[0]! : null, group.cause)}
      </p>
      {can('view:incidents') && (
        <Button asChild variant="secondary">
          <Link to={`/imprevistos/${group.incidentId}`}>
            {can('incident:decide') ? ca.incidents.action.choose_alternative : ca.audit.openIncident}
          </Link>
        </Button>
      )}
    </div>
  )
}

const SWATCH: Record<AppointmentTone, string> = {
  scheduled: 'border-info bg-info-bg',
  confirmed: 'border-brand bg-brand-soft',
  conflict: 'border-critical bg-critical-bg',
  proposed: 'border-dashed border-pending bg-pending-bg',
  done: 'border-line-strong bg-unavailable',
  request: 'border-pending bg-pending-bg',
}
const TONE_ORDER: AppointmentTone[] = ['done', 'scheduled', 'confirmed', 'proposed', 'request', 'conflict']

/** Només els estats que surten a la graella. */
function Legend({ tones, margin }: { tones: readonly AppointmentTone[]; margin: number | undefined }) {
  const entries: { label: string; swatch: string; icon?: LucideIcon }[] = [
    ...(margin === undefined
      ? []
      : [
          { label: text.free, swatch: 'border-line-strong bg-surface' },
          { label: text.unavailable, swatch: 'border-unavailable bg-unavailable' },
          { label: text.margin(margin), swatch: 'border-dashed border-line-strong bg-page' },
        ]),
    ...TONE_ORDER.filter((tone) => tones.includes(tone)).map((tone) => ({ label: text.tone[tone], swatch: SWATCH[tone], icon: APPOINTMENT_ICONS[tone] })),
    { label: 'Espai lliure: afegir cita', swatch: 'border-dashed border-brand bg-brand-soft' },
  ]
  return (
    <ul aria-label={text.legend} className="mt-4.5 flex shrink-0 flex-wrap short:mt-2.5 gap-x-5 gap-y-2 text-small text-ink-soft">
      {entries.map(({ label, swatch, icon: Icon }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span aria-hidden className={cn('h-3 w-4 rounded-[3px] border', swatch)} />
          {Icon && <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />}
          {label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <Phone className="size-3.5" aria-hidden />
        Telefònica (sense icona: presencial)
      </li>
    </ul>
  )
}
