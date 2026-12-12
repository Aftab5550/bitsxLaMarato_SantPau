import { useRef, useState } from 'react'
import type { Alternative, Incident } from '@/api/contract'
import { useApprove, useConfirmCancellation, useReject } from '@/api/incidents'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { checksState } from './metrics'

const text = ca.incident

interface DecisionFormProps {
  incident: Incident
  /** Sense alternativa només es pot rebutjar: és una petició que no té proposta. */
  alternative: Alternative | undefined
}

/** Aprovar, rebutjar o anul·lar sempre demana un motiu escrit per una persona. */
export function DecisionForm({ incident, alternative }: DecisionFormProps) {
  const [reason, setReason] = useState('')
  const [attempted, setAttempted] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const approve = useApprove(incident.id)
  const reject = useReject(incident.id)
  const cancel = useConfirmCancellation(incident.id)
  const busy = approve.isPending || reject.isPending || cancel.isPending
  const cancels = incident.request?.kind === 'cancel'
  const written = reason.trim()
  const people = new Set(alternative?.changes.map((change) => change.participant_id))

  const withReason = (decide: () => void) => {
    setAttempted(true)
    if (written === '') input.current?.focus()
    else decide()
  }
  const submitReject = () => withReason(() => reject.mutate({ reason: written }))
  const submitCancel = () => withReason(() => cancel.mutate({ reason: written }))
  const submitApprove = (chosen: Alternative) =>
    withReason(() =>
      approve.mutate({
        alternative_id: chosen.id,
        reason: written,
        // La versió amb què es van calcular les alternatives que s'estan veient.
        agenda_version: incident.base_agenda_version,
      }),
    )

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (alternative) submitApprove(alternative)
        else if (cancels) submitCancel()
        else submitReject()
      }}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <Field
            label={alternative ? text.reason : cancels ? text.decideReason : text.rejectReason}
            hint={incident.type === 'participant_request' ? text.reasonIsRead : undefined}
            error={attempted && written === '' ? (cancels ? text.decideReasonMissing : text.reasonMissing) : null}
          >
            {(field) => (
              <Input
                {...field}
                ref={input}
                required
                autoComplete="off"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </Field>
        </div>
        {/* mt-6: alineats amb el camp, no amb la seva etiqueta */}
        <Button variant="danger" className="mt-6" disabled={busy} onClick={submitReject}>
          {alternative ? text.rejectAll : text.rejectRequest}
        </Button>
        {alternative && (
          <Button type="submit" className="mt-6" disabled={busy || checksState(alternative).kind !== 'ok'}>
            {text.approve(people.size)}
          </Button>
        )}
        {!alternative && cancels && (
          <Button type="submit" className="mt-6" disabled={busy}>
            {text.confirmCancellation}
          </Button>
        )}
      </div>
      <ActionError error={approve.error ?? reject.error ?? cancel.error} />
    </form>
  )
}
