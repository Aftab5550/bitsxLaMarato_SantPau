import { useRef, useState } from 'react'
import { useAgenda } from '@/api/agenda'
import { useCreateBlock, usePreviewBlock } from '@/api/capacity'
import type { Appointment, Block, SectionAvailability } from '@/api/contract'
import { useActivityNames } from '@/api/studies'
import { useSession } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { availableRanges } from '@/features/agenda/layout'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayLong, formatTimeRange } from '@/lib/dates'
import { lowerFirst } from '@/lib/text'

const text = ca.block

export interface ClosedSlot {
  message: string
  incidentId: string | null
}

interface BlockDialogProps {
  section: SectionAvailability
  onClosed: (closed: ClosedSlot) => void
}

export function BlockDialog({ section, onClosed }: BlockDialogProps) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="quiet" className="px-2 text-small font-semibold" aria-label={ca.capacity.editLabel(section.name)}>
          {ca.capacity.edit}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{text.title(section.name)}</DialogTitle>
        <DialogDescription>{text.detail}</DialogDescription>
        <BlockForm
          group={section.group}
          onClosed={(closed) => {
            setOpen(false)
            onClosed(closed)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function BlockForm({ group, onClosed }: { group: string; onClosed: (closed: ClosedSlot) => void }) {
  const { now } = useSession()
  const [chosenId, setChosenId] = useState<string>()
  const [day, setDay] = useState(dayOf(now))
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [attempted, setAttempted] = useState(false)
  const reasonInput = useRef<HTMLInputElement>(null)

  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day)
  const agenda = useAgenda({ from: day, to: day, enabled: validDay })
  const resources = agenda.data?.resources.filter((item) => item.group === group) ?? []
  const resource = resources.find((item) => item.id === chosenId) ?? resources[0]

  const complete = resource && validDay && from !== '' && to !== ''
  const ordered = from < to
  const slot = complete && ordered ? { resource_id: resource.id, start: `${day}T${from}`, end: `${day}T${to}` } : null
  const preview = usePreviewBlock(slot)
  const create = useCreateBlock()
  const affected = slot && !preview.isPlaceholderData && !preview.isError ? preview.data?.affected : undefined

  return (
    <form
      noValidate
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!slot || !resource || !affected) return
        setAttempted(true)
        if (reason.trim() === '') {
          reasonInput.current?.focus()
          return
        }
        // Els errors es mostren amb `create.error`.
        create.mutateAsync({ ...slot, reason: reason.trim() }).then(
          (block: Block) =>
            onClosed({
              message: text.done(
                resource.name,
                `${formatDayLong(block.start)}, de ${formatTimeRange(block.start, block.end)}`,
              ),
              incidentId: block.incident_id,
            }),
          () => undefined,
        )
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label={text.resource}>
          {(field) => (
            <Select {...field} value={resource?.id ?? ''} onChange={(event) => setChosenId(event.target.value)}>
              {resources.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={text.day}>
          {(field) => (
            <Input {...field} type="date" min={dayOf(now)} value={day} onChange={(event) => setDay(event.target.value)} />
          )}
        </Field>
        <Field label={text.from}>
          {(field) => (
            <Input {...field} type="time" step={300} value={from} onChange={(event) => setFrom(event.target.value)} />
          )}
        </Field>
        <Field label={text.to} error={complete && !ordered ? text.wrongOrder : null}>
          {(field) => (
            <Input {...field} type="time" step={300} value={to} onChange={(event) => setTo(event.target.value)} />
          )}
        </Field>
      </div>
      {/* Què té obert aquell dia, per no haver d'anar a l'agenda. */}
      {resource && agenda.data && (
        <p className="mt-3 text-small text-ink-soft">
          {ca.agenda.availableRanges(
            availableRanges(agenda.data.slots.filter((item) => item.resource_id === resource.id)).map((range) =>
              ca.agenda.range(formatTimeRange(range.start, range.end)),
            ),
          )}{' '}
          {agenda.data.blocks
            .filter((block) => block.resource_id === resource.id)
            .map((block) => text.alreadyClosed(formatTimeRange(block.start, block.end), block.reason))
            .join(' ')}
        </p>
      )}

      <div role="status" className="mt-3 min-h-17 rounded-control border border-line bg-page px-3.5 py-3">
        {!slot && <p className="text-ink-soft">{text.incomplete}</p>}
        {slot && !affected && !preview.isError && <p className="text-ink-soft">{text.checking}</p>}
        {affected && <Affected appointments={affected} />}
        <ActionError error={slot && preview.error} />
      </div>

      <div className="mt-4">
        <Field label={text.reason} error={attempted && reason.trim() === '' ? text.reasonMissing : null}>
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
      <ActionError error={create.error ?? agenda.error} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">{text.cancel}</Button>
        </DialogClose>
        <Button type="submit" disabled={!affected || create.isPending}>
          {affected && affected.length > 0 ? text.submitWithIncident : text.submit}
        </Button>
      </DialogFooter>
    </form>
  )
}

function Affected({ appointments }: { appointments: readonly Appointment[] }) {
  const activityName = useActivityNames()
  if (appointments.length === 0) return <StatusTag tone="confirmed">{text.none}</StatusTag>
  return (
    <>
      <StatusTag tone="critical">{text.affected(appointments.length)}</StatusTag>
      <ul className="mt-2">
        {appointments.map((item) => (
          <li key={item.id}>
            {`${item.participant_id}, ${lowerFirst(activityName(item.study_id, item.activity_id))}, de ${formatTimeRange(item.start, item.end)}`}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-small text-ink-soft">{text.affectedDetail}</p>
    </>
  )
}
