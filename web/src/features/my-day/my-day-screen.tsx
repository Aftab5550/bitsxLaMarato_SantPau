import { useState } from 'react'
import { Link } from 'react-router'
import { useAgenda } from '@/api/agenda'
import type { Appointment, MyDay, Resource } from '@/api/contract'
import { useMyDay } from '@/api/my-day'
import { useActivityNames } from '@/api/studies'
import { AppointmentStatus } from '@/components/appointment-status'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { Screen } from '@/components/screen'
import { Button } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { addDays, dayOf, formatDayTime, formatTime, formatTimeRange } from '@/lib/dates'
import { formatList } from '@/lib/text'
import { cn } from '@/lib/utils'
import { VisitFormScreen } from './visit-form'

const text = ca.myDay

const namesOf = (item: Appointment, resources: readonly Resource[], space: boolean) =>
  formatList(
    resources
      .filter((resource) => item.resource_ids.includes(resource.id) && (resource.kind === 'space') === space)
      .map((resource) => resource.name),
  )

export function MyDayScreen() {
  const day = useMyDay()
  const [chosen, setChosen] = useState<string>()
  const all = day.data ? [...day.data.today, ...day.data.upcoming] : []
  // D'entrada, la visita que té la plantilla oberta.
  const selected = all.find((item) => item.id === (chosen ?? day.data?.form?.appointment_id)) ?? all[0]
  const form = day.data?.form

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="relative w-79 shrink-0 overflow-y-auto border-r border-line py-6 pr-5 pl-6 print:hidden">
        <h1 className="text-screen">{text.title}</h1>
        <QueryView query={day} loading={<LoadingState rows={5} />}>
          {(data) => <DayList day={data} selected={selected} onSelect={setChosen} />}
        </QueryView>
      </div>
      {form && selected?.id === form.appointment_id ? (
        <VisitFormScreen key={form.id} form={form} appointment={selected} />
      ) : (
        <Screen name={text.title}>
          {day.isPending && <LoadingState rows={8} />}
          {day.data &&
            (selected ? (
              <EmptyState
                title={text.noForm}
                detail={text.noFormDetail}
                action={
                  <Button asChild variant="secondary">
                    <Link to={`/participants/${selected.participant_id}`}>
                      {text.openParticipant(selected.participant_id)}
                    </Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState title={text.empty} detail={text.emptyDetail} />
            ))}
        </Screen>
      )}
    </div>
  )
}

interface DayListProps {
  day: MyDay
  selected: Appointment | undefined
  onSelect: (id: string) => void
}

function DayList({ day, selected, onSelect }: DayListProps) {
  const { date, today, upcoming, circuit } = day
  const activityName = useActivityNames()
  // Els noms de persones i sales venen de l'agenda: El meu dia només en porta els identificadors.
  const resources = useAgenda({ from: date, to: date }).data?.resources ?? []
  const tomorrow = addDays(date, 1)
  const appointments = [...today, ...upcoming]
  const range = (item: Appointment) => {
    const time = formatTimeRange(item.start, item.end)
    const itemDay = dayOf(item.start)
    if (itemDay === date) return time
    return itemDay === tomorrow ? text.tomorrow(time) : `${formatDayTime(item.start)} a ${formatTime(item.end)}`
  }
  return (
    <>
      <p className="mt-4 text-small text-ink-soft">
        {text.summary(today.length, upcoming.length, [...new Set(appointments.map((item) => item.participant_id))])}
      </p>
      <ul aria-label={text.appointments} className="mt-4 flex flex-col gap-2">
        {appointments.map((item) => {
          const isSelected = item.id === selected?.id
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(item.id)}
                className={cn(
                  'flex w-full flex-col items-start gap-1 rounded-control border px-3.5 py-3 text-left',
                  isSelected ? 'border-brand-action bg-brand-soft' : 'border-line hover:bg-page',
                )}
              >
                <span className={cn('text-small font-semibold', isSelected ? 'text-brand-strong' : 'text-ink-soft')}>
                  {range(item)}
                </span>
                <span className="text-item">{activityName(item.study_id, item.activity_id)}</span>
                <span className="text-small text-ink-soft">
                  {text.place(item.participant_id, namesOf(item, resources, true))}
                </span>
                <AppointmentStatus appointment={item} />
              </button>
            </li>
          )
        })}
      </ul>
      {circuit[0] && (
        <section className="mt-7">
          <h2 className="text-item">{text.circuit(circuit[0].appointment.participant_id)}</h2>
          <ol className="mt-2 flex flex-col gap-2">
            {circuit.map(({ appointment: item, mine }) => {
              const who = mine ? text.step.you : namesOf(item, resources, false)
              const now = item.status === 'in_progress'
              const done = item.status === 'done'
              const itemDay = dayOf(item.start)
              const time =
                itemDay === date
                  ? formatTime(item.start)
                  : itemDay === tomorrow
                    ? text.step.tomorrow(formatTime(item.start))
                    : formatDayTime(item.start)
              return (
                <li key={item.id} aria-current={now ? 'step' : undefined} className="flex gap-2.5 text-small">
                  <span
                    aria-hidden
                    className={cn(
                      'mt-1 size-3 shrink-0 rounded-full',
                      done && 'bg-brand-action',
                      now && 'border-4 border-brand-action',
                      !done && !now && 'border-2 border-line-strong',
                    )}
                  />
                  <div>
                    <p className={cn(now && 'font-semibold')}>{activityName(item.study_id, item.activity_id)}</p>
                    <p className="text-ink-soft">
                      {done ? text.step.done(who) : now ? text.step.now(who) : text.step.at(time, who)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      )}
    </>
  )
}
