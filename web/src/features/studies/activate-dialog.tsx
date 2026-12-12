import { useState } from 'react'
import type { StudyImportPreview } from '@/api/contract'
import { useActivateStudy } from '@/api/studies'
import { useSession } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { dayOf, formatDayLong, formatInMonth } from '@/lib/dates'

const text = ca.studyImport

interface ActivateDialogProps {
  preview: StudyImportPreview
  onActivated: (message: string) => void
}

/** Tercer pas. La data proposada ve de l'API i la persona la pot canviar. */
export function ActivateDialog({ preview, onActivated }: ActivateDialogProps) {
  const { study, suggested_start: suggested, shared_resources: resources } = preview
  const { now } = useSession()
  const [start, setStart] = useState(suggested ?? '')
  const [attempted, setAttempted] = useState(false)
  const activate = useActivateStudy(preview.import_id)
  const unconfirmed = resources.filter((item) => item.fit === 'unknown').map((item) => item.name)
  const past = start !== '' && start < dayOf(now)

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>{text.activateIn(suggested && formatInMonth(suggested))}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{text.activateTitle(study.name)}</DialogTitle>
        <DialogDescription>{text.activateDetail}</DialogDescription>
        <form
          noValidate
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault()
            setAttempted(true)
            if (start === '' || past) return
            // Els errors es mostren amb `activate.error`.
            void activate.mutateAsync(start).then(
              () => onActivated(ca.studies.activated(study.name, formatDayLong(start))),
              () => undefined,
            )
          }}
        >
          <Field label={text.start} error={past ? text.startPast : attempted && start === '' ? text.startMissing : null}>
            {(field) => (
              <Input
                {...field}
                type="date"
                required
                min={dayOf(now)}
                value={start}
                onChange={(event) => setStart(event.target.value)}
                className="w-50"
              />
            )}
          </Field>
          <div role="status" className="mt-3 flex flex-col gap-1 text-small text-warning">
            {suggested && start !== '' && !past && start < suggested && (
              <p>{text.beforeSuggested(formatDayLong(suggested))}</p>
            )}
            {!suggested && <p>{text.noSuggestion}</p>}
            {unconfirmed.length > 0 && <p>{text.unconfirmed(unconfirmed)}</p>}
          </div>
          <ActionError error={activate.error} />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{text.cancel}</Button>
            </DialogClose>
            <Button type="submit" disabled={activate.isPending}>
              {text.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
