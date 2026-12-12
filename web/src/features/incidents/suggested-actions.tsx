import { useState } from 'react'
import type { Incident, SuggestedAction } from '@/api/contract'
import { useTakeAction } from '@/api/incidents'
import { useCan } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { formatTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { ReminderAction } from './incident-row'

const text = ca.incident
const ROW = 'flex min-h-17 items-center justify-between gap-6 border-b border-line py-3'

function ActionDialog({ incident, action, primary }: { incident: Incident; action: SuggestedAction; primary: boolean }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const take = useTakeAction(incident.id)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={primary ? 'primary' : 'secondary'}>
          {text.actionButton(action.kind, incident.affected_participants[0] ?? '')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            take.mutate({ kind: action.kind, note: note.trim() || null }, { onSuccess: () => setOpen(false) })
          }}
        >
          <DialogTitle>{action.title}</DialogTitle>
          <DialogDescription>{text.actionDialog}</DialogDescription>
          <div className="mt-4">
            <Field label={text.actionNote}>
              {(field) => <Textarea {...field} value={note} onChange={(event) => setNote(event.target.value)} />}
            </Field>
          </div>
          <ActionError error={take.error} />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{text.cancel}</Button>
            </DialogClose>
            <Button type="submit" disabled={take.isPending}>
              {text.actionConfirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Botó per encarregar-se d'una acció, o qui ja ho ha fet. */
export function ActionControl({ incident, action }: { incident: Incident; action: SuggestedAction }) {
  const can = useCan()
  const taken = incident.taken_actions.find((item) => item.kind === action.kind)
  if (taken) return <StatusTag tone="confirmed">{text.actionTaken(taken.by, formatTime(taken.at))}</StatusTag>
  if (!action.applicable || !can('incident:decide')) return null
  const first = incident.suggested_actions.find((item) => item.applicable)
  return <ActionDialog incident={incident} action={action} primary={action.kind === first?.kind} />
}

/** Opcions perquè les valori una persona. Cap s'aplica sola. */
export function SuggestedActions({ incident }: { incident: Incident }) {
  const can = useCan()
  return (
    <section className="mt-6">
      <h2 className="text-section">{text.whatToDo}</h2>
      <ul className="mt-2.5 border-t border-line-strong">
        {incident.suggested_actions.map((action) => (
          <li key={action.kind} className={ROW}>
            <div>
              <h3 className={cn('text-item', !action.applicable && 'text-ink-soft')}>{action.title}</h3>
              <p className="mt-0.5 text-small text-ink-soft">{action.detail}</p>
            </div>
            <ActionControl incident={incident} action={action} />
          </li>
        ))}
        {incident.action === 'send_reminder' && (
          <li className={ROW}>
            <p className="text-item">{text.remindSection}</p>
            {can('incident:remind') && <ReminderAction incident={incident} variant="primary" />}
          </li>
        )}
      </ul>
    </section>
  )
}
