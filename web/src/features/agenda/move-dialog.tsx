import { useRef, useState } from 'react'
import { useCheckMove, useMoveAppointment } from '@/api/agenda'
import { IS_DEMO } from '@/api/demo'
import type { Appointment, MoveCheck, MoveRequest, Resource } from '@/api/contract'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { addMinutes, dayOf, formatTime, minutesBetween } from '@/lib/dates'

const text = ca.move

interface MoveDialogProps {
  item: Appointment
  title: string
  current: string
  resources: readonly Resource[]
  agendaVersion: number
  onMoved: (start: string) => void
}

export function MoveDialog({ title, current, onMoved, ...form }: MoveDialogProps) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">{ca.agenda.panel.move}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{text.current(current)}</DialogDescription>
        {/* El contingut es munta en obrir: el formulari sempre comença amb les dades actuals. */}
        <MoveForm
          {...form}
          onMoved={(start) => {
            setOpen(false)
            onMoved(start)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function MoveForm({ item, resources, agendaVersion, onMoved }: Omit<MoveDialogProps, 'title' | 'current'>) {
  const [day, setDay] = useState(dayOf(item.start))
  const [time, setTime] = useState(item.start.slice(11))
  const [resourceIds, setResourceIds] = useState(item.resource_ids)
  const [reason, setReason] = useState('')
  const [attempted, setAttempted] = useState(false)
  const reasonInput = useRef<HTMLInputElement>(null)

  const start = `${day}T${time}`
  const complete = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)
  const changed = start !== item.start || resourceIds.some((id, index) => id !== item.resource_ids[index])
  const request: MoveRequest | null =
    complete && changed
      ? { appointment_id: item.id, start, resource_ids: resourceIds, agenda_version: agendaVersion }
      : null
  const check = useCheckMove(request)
  const move = useMoveAppointment()
  // Amb valors nous, el resultat anterior encara es veu, però ja no serveix per moure.
  const current = request && !check.isPlaceholderData && !check.isError ? check.data : undefined
  const missingReason = attempted && reason.trim() === ''

  return (
    <form
      noValidate
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!request || !current?.allowed) return
        setAttempted(true)
        if (reason.trim() === '') reasonInput.current?.focus()
        else {
          // La promesa es resol amb l'agenda ja actualitzada, encara que aquest formulari s'hagi desmuntat.
          // Els errors es mostren amb `move.error`.
          move.mutateAsync({ ...request, reason: reason.trim() }).then(() => onMoved(start), () => undefined)
        }
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label={text.day}>
          {(field) => <Input {...field} type="date" value={day} onChange={(event) => setDay(event.target.value)} />}
        </Field>
        <Field
          label={text.time}
          hint={complete ? text.ends(formatTime(addMinutes(start, minutesBetween(item.start, item.end)))) : undefined}
        >
          {(field) => (
            <Input {...field} type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} />
          )}
        </Field>
        {resourceIds.map((id, index) => {
          const resource = resources.find((candidate) => candidate.id === id)
          if (!resource) return null
          return (
            <Field key={item.resource_ids[index]} label={text.resource(resource.kind)}>
              {(field) => (
                <Select
                  {...field}
                  value={id}
                  onChange={(event) => setResourceIds(resourceIds.with(index, event.target.value))}
                >
                  {resources
                    .filter((candidate) => candidate.group === resource.group)
                    .map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.name}
                      </option>
                    ))}
                </Select>
              )}
            </Field>
          )
        })}
      </div>

      <div role="status" className="mt-4 min-h-17 rounded-control border border-line bg-page px-3.5 py-3">
        {!request && <p className="text-ink-soft">{text.untouched}</p>}
        {request && !current && !check.isError && <p className="text-ink-soft">{text.checking}</p>}
        {current && <CheckResult check={current} />}
        <ActionError error={request && check.error} />
      </div>

      <div className="mt-4">
        <Field label={text.reason} error={missingReason ? text.reasonMissing : null}>
          {(field) => (
            <Input
              {...field}
              ref={reasonInput}
              required
              autoComplete="off"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>
      </div>
      <ActionError error={move.error} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">{text.cancel}</Button>
        </DialogClose>
        <Button type="submit" disabled={!current?.allowed || move.isPending}>
          {text.submit(current?.affected_participants.length ?? 1)}
        </Button>
      </DialogFooter>
    </form>
  )
}

function CheckResult({ check }: { check: MoveCheck }) {
  const failed = check.checks.filter((item) => !item.ok)
  const fullProtocol = check.checks.some((item) => item.rule !== 'R07')
  return (
    <>
      {check.allowed ? (
        <StatusTag tone="confirmed">{text.allowed(check.checks.map((item) => item.rule))}</StatusTag>
      ) : (
        <StatusTag tone="critical">{text.notAllowed}</StatusTag>
      )}
      {failed.length > 0 && (
        <ul className="mt-2">
          {failed.map((item) => (
            <li key={`${item.rule}-${item.message}`}>{`${item.rule}: ${item.message}`}</li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-small text-ink-soft">
        {text.affected(check.affected_participants)} {IS_DEMO && !fullProtocol && text.example}
      </p>
    </>
  )
}
