import { useId, useState, type ReactNode } from 'react'
import type { AdverseEventEntry, Appointment, MedicationEntry, TemplateField, VisitForm } from '@/api/contract'
import { useAddAdverseEvent, useSaveForm, useValidateForm, type FormContent } from '@/api/my-day'
import { useStudy } from '@/api/studies'
import { useCan } from '@/app/session'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { Screen } from '@/components/screen'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { ca } from '@/i18n/ca'
import { formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { cn } from '@/lib/utils'
import { useAutosave } from './use-autosave'

const text = ca.visitForm
const EVENT_OPTIONS = [
  { value: 'active', label: text.event.active },
  { value: 'resolved', label: text.event.resolved },
] as const
const MEDICATION_OPTIONS = [
  { value: 'same', label: text.medication.same },
  { value: 'changed', label: text.medication.changed },
  { value: 'stopped', label: text.medication.stopped },
] as const

/** Plantilla de la visita. L'API diu què falta per validar: la web no ho calcula. */
export function VisitFormScreen({ form, appointment }: { form: VisitForm; appointment: Appointment }) {
  const can = useCan()
  const study = useStudy(appointment.study_id).data
  const save = useSaveForm(form.id)
  const add = useAddAdverseEvent(form.id)
  const validate = useValidateForm(form.id)
  const { value, change, flush } = useAutosave<FormContent>({
    initial: { values: form.values, adverse_events: form.adverse_events, medication: form.medication },
    save: save.mutateAsync,
  })
  const locked = form.status === 'validated' || !can('visit:validate') || validate.isPending

  const visits = [...(study?.visits ?? [])].sort((a, b) => a.order - b.order)
  const index = visits.findIndex((visit) => visit.id === form.visit_id)
  const visit = ca.cause.visit(visits[index]?.name ?? form.visit_id)
  const previous = visits[index - 1]
  const previousVisit = previous && ca.cause.visit(previous.name)
  const title = text.title(upperFirst(visit), form.participant_id, text.specialty[form.specialty])

  const addEvent = async (description: string) => {
    await flush()
    const { adverse_events: events } = await add.mutateAsync(description)
    const added = events.at(-1)
    if (added) change((current) => ({ ...current, adverse_events: [...current.adverse_events, added] }))
  }
  const submit = () =>
    // Els errors es mostren amb `save.error` i `validate.error`.
    void flush()
      .then(() => validate.mutateAsync())
      .catch(() => undefined)

  const renderField = (field: TemplateField): ReactNode => {
    switch (field.kind) {
      case 'adverse_events':
        return (
          <AdverseEvents
            events={value.adverse_events}
            previousVisit={previousVisit}
            locked={locked}
            onChange={(adverse_events) => change((current) => ({ ...current, adverse_events }))}
            onAdd={addEvent}
            adding={add.isPending}
            error={add.error}
          />
        )
      case 'medication':
        return (
          <Medication
            items={value.medication}
            locked={locked}
            onChange={(medication) => change((current) => ({ ...current, medication }))}
          />
        )
      case 'results':
        return (
          <dl className="grid grid-cols-4 gap-3">
            {form.previous_results.map((result) => (
              <div key={result.label} className="rounded-control bg-page px-3 py-2">
                <dt className="text-small text-ink-soft">{result.label}</dt>
                <dd className="text-item">{result.value}</dd>
              </div>
            ))}
          </dl>
        )
      default:
        return null
    }
  }

  return (
    <Screen
      name={ca.myDay.title}
      footer={
        <Footer
          form={form}
          appointment={appointment}
          locked={locked}
          saving={save.isPending}
          error={save.error ?? validate.error}
          onRetry={save.isError ? () => void flush().catch(() => undefined) : undefined}
          onValidate={submit}
        />
      }
    >
      <header className="mb-6 flex items-start justify-between gap-6">
        <div>
          <h2 className="text-section">{title}</h2>
          <p className="mt-0.5 text-small text-ink-soft">
            {study && text.detail(study.name, study.version)}
            {previousVisit && text.previous(previousVisit)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <StatusTag tone={form.status === 'validated' ? 'confirmed' : 'pending'}>{text.status[form.status]}</StatusTag>
          <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
            {text.print}
          </Button>
        </div>
      </header>
      <div className="flex flex-col gap-7">
        {form.fields.map((field) => {
          const control = renderField(field)
          return control ? (
            <section key={field.id} aria-label={field.label}>
              <h3 className="mb-2 text-item">{field.label}</h3>
              {control}
            </section>
          ) : (
            <TextField
              key={field.id}
              field={field}
              value={value.values[field.id] ?? ''}
              locked={locked}
              onChange={(next) => change((current) => ({ ...current, values: { ...current.values, [field.id]: next } }))}
            />
          )
        })}
      </div>
    </Screen>
  )
}

interface TextFieldProps {
  field: TemplateField
  value: string
  locked: boolean
  onChange: (value: string) => void
}

/** Text lliure, i també constants i puntuacions fins que el contracte en digui les unitats. */
function TextField({ field, value, locked, onChange }: TextFieldProps) {
  const id = useId()
  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2.5">
        <label htmlFor={id} className="text-item">
          {field.label}
        </label>
        {!field.required && <span className="text-small text-ink-soft">{text.optional}</span>}
      </div>
      <Textarea
        id={id}
        required={field.required}
        readOnly={locked}
        placeholder={field.required || locked ? undefined : text.notesPlaceholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(locked && 'bg-page')}
      />
    </div>
  )
}

interface AdverseEventsProps {
  events: readonly AdverseEventEntry[]
  previousVisit: string | undefined
  locked: boolean
  onChange: (events: AdverseEventEntry[]) => void
  onAdd: (description: string) => Promise<void>
  adding: boolean
  error: unknown
}

function AdverseEvents({ events, previousVisit, locked, onChange, onAdd, adding, error }: AdverseEventsProps) {
  return (
    <>
      {events.length === 0 && <p className="text-ink-soft">{text.noItems}</p>}
      <ul className="flex flex-col gap-2">
        {events.map((event) => {
          const toReview = event.previous_status === 'active' && event.current_status === null
          const closed = event.previous_status === 'closed'
          return (
            <li
              key={event.record_id}
              className={cn(
                'flex min-h-11.5 items-center justify-between gap-4 rounded-control border px-3.5 py-2',
                toReview ? 'border-warning bg-warning-bg' : 'border-line',
              )}
            >
              <div>
                <p className={closed ? 'text-ink-soft' : 'text-item'}>{text.record(event.record_id, event.text)}</p>
                {toReview && previousVisit && (
                  <p className="text-small text-warning">{text.wasActive(previousVisit)}</p>
                )}
                {event.previous_status === null && <p className="text-small text-ink-soft">{text.isNew}</p>}
              </div>
              {closed ? (
                <StatusTag tone="neutral">{text.closed}</StatusTag>
              ) : (
                <Segmented
                  label={text.event.label(event.record_id)}
                  options={EVENT_OPTIONS}
                  value={event.current_status}
                  disabled={locked}
                  onChange={(current_status) =>
                    onChange(
                      events.map((item) => (item.record_id === event.record_id ? { ...item, current_status } : item)),
                    )
                  }
                />
              )}
            </li>
          )
        })}
      </ul>
      {!locked && <NewEvent onAdd={onAdd} adding={adding} error={error} />}
    </>
  )
}

function NewEvent({ onAdd, adding, error }: Pick<AdverseEventsProps, 'onAdd' | 'adding' | 'error'>) {
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [attempted, setAttempted] = useState(false)
  const close = () => {
    setOpen(false)
    setDescription('')
    setAttempted(false)
  }
  if (!open) {
    return (
      <Button variant="quiet" className="mt-1 -ml-2 h-8 px-2 text-small font-semibold print:hidden" onClick={() => setOpen(true)}>
        {text.addEvent}
      </Button>
    )
  }
  return (
    <form
      noValidate
      className="mt-2 flex items-start gap-2 print:hidden"
      onSubmit={(event) => {
        event.preventDefault()
        setAttempted(true)
        // L'error el mostra `error`, que ve de la mutació.
        if (description.trim()) void onAdd(description.trim()).then(close, () => undefined)
      }}
    >
      <div className="flex-1">
        <Field label={text.newEvent} error={attempted && !description.trim() ? text.newEventMissing : null}>
          {(field) => (
            <Input
              {...field}
              autoFocus
              autoComplete="off"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </Field>
        <ActionError error={error} />
      </div>
      <Button variant="secondary" className="mt-6" onClick={close}>
        {text.cancelAdd}
      </Button>
      <Button type="submit" className="mt-6" disabled={adding}>
        {text.add}
      </Button>
    </form>
  )
}

interface MedicationProps {
  items: readonly MedicationEntry[]
  locked: boolean
  onChange: (items: MedicationEntry[]) => void
}

function Medication({ items, locked, onChange }: MedicationProps) {
  if (items.length === 0) return <p className="text-ink-soft">{text.noItems}</p>
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li
          key={item.record_id}
          className="flex min-h-12 items-center justify-between gap-4 rounded-control border border-line px-3.5 py-1.5"
        >
          {text.record(item.record_id, item.text)}
          <Segmented
            label={text.medication.label(item.record_id)}
            options={MEDICATION_OPTIONS}
            value={item.change}
            disabled={locked}
            onChange={(next) =>
              onChange(items.map((other) => (other.record_id === item.record_id ? { ...other, change: next } : other)))
            }
          />
        </li>
      ))}
    </ul>
  )
}

interface FooterProps {
  form: VisitForm
  appointment: Appointment
  locked: boolean
  saving: boolean
  error: unknown
  onRetry: (() => void) | undefined
  onValidate: () => void
}

function Footer({ form, appointment, locked, saving, error, onRetry, onValidate }: FooterProps) {
  if (form.status === 'validated') {
    const { validated } = appointment
    return (
      <p role="status" className="text-item">
        {validated ? text.validated(validated.by, formatTime(validated.at)) : text.status.validated}
      </p>
    )
  }
  // `missing` barreja camps i esdeveniments: els camps es diuen pel seu nom.
  const label = new Map(form.fields.map((field) => [field.id, field.label]))
  const fields = form.missing.flatMap((id) => label.get(id) ?? [])
  const records = form.missing.filter((id) => !label.has(id))
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <p role="status" className="text-item">
          {form.missing.length > 0 ? text.missing(records, fields) : text.ready}
        </p>
        <p className="text-small text-ink-soft">
          {saving ? text.saving : form.saved_at && text.saved(formatTime(form.saved_at))} {text.onceValidated}
        </p>
        <ActionError error={error} />
      </div>
      <div className="flex shrink-0 gap-3">
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            {text.retry}
          </Button>
        )}
        <Button disabled={locked || form.missing.length > 0} onClick={onValidate}>
          {text.validate}
        </Button>
      </div>
    </div>
  )
}
