import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Input, Select } from '@/components/ui/input'
import { BigButton, SendError } from './components'
import { bringIntoView } from './scroll'
import { text } from './text'

export const Problem = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">
    {children}
  </p>
)

interface TextFieldProps extends Omit<ComponentProps<typeof Input>, 'id' | 'value' | 'onChange'> {
  label: string
  help?: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ label, help, value, onChange, ...input }: TextFieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      {help && <p id={`${id}-help`} className="text-ink-soft">{help}</p>}
      <Input
        {...input}
        id={id}
        aria-describedby={help ? `${id}-help` : undefined}
        className="mt-2 h-auto min-h-14 px-4 text-portal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

export interface FormStep {
  title: string
  content: ReactNode
  /** Què falta per continuar */
  problem: string | null
}

interface StepFormProps {
  steps: readonly FormStep[]
  send: string
  pending: boolean
  error: unknown
  onSend: () => void
  onCancel: () => void
}

/** Una pregunta per pas. El títol rep el focus en canviar, perquè el lector de pantalla llegeixi la pregunta nova. */
export function StepForm({ steps, send, pending, error, onSend, onCancel }: StepFormProps) {
  const [position, setPosition] = useState(0)
  const [attempted, setAttempted] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    bringIntoView(title.current)
  }, [position])
  const { title: name, content, problem } = steps[position]!
  const last = position === steps.length - 1
  const go = (next: number) => {
    setAttempted(false)
    setPosition(next)
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-5 rounded-panel border border-line-strong px-5 py-5"
      onSubmit={(event) => {
        event.preventDefault()
        setAttempted(true)
        if (problem || pending) return
        if (last) onSend()
        else go(position + 1)
      }}
    >
      <div>
        <p className="text-ink-soft">{text.steps.position(position + 1, steps.length)}</p>
        <h2 ref={title} tabIndex={-1} className="text-portal-date font-semibold text-balance outline-none">{name}</h2>
      </div>
      {content}
      {attempted && problem && <Problem>{problem}</Problem>}
      <SendError error={error} />
      <div className="flex flex-col gap-3">
        <BigButton type="submit" disabled={pending}>
          {!last ? text.steps.next : pending ? text.confirm.sending : send}
        </BigButton>
        <BigButton
          variant="secondary"
          disabled={pending}
          onClick={() => (position === 0 ? onCancel() : go(position - 1))}
        >
          {position === 0 ? text.steps.cancel : text.steps.previous}
        </BigButton>
      </div>
    </form>
  )
}

interface FullFormProps extends Omit<StepFormProps, 'onCancel'> {
  title: string
  onCancel?: () => void
}

/** Totes les preguntes en una sola pàgina. En enviar, diu la primera cosa que falta. */
export function FullForm({ title, steps, send, pending, error, onSend, onCancel }: FullFormProps) {
  const [attempted, setAttempted] = useState(false)
  const problem = steps.find((step) => step.problem)?.problem ?? null
  const heading = useId()
  return (
    <form
      noValidate
      aria-labelledby={heading}
      className="flex flex-col gap-6 rounded-panel border border-line-strong px-5 py-5"
      onSubmit={(event) => {
        event.preventDefault()
        setAttempted(true)
        if (problem || pending) return
        onSend()
      }}
    >
      <h2 id={heading} className="text-portal-date font-semibold text-balance">{title}</h2>
      {steps.map((step, index) => (
        <div key={index} className="flex flex-col gap-4">
          {step.title && <h3 className="text-portal-lead font-semibold">{step.title}</h3>}
          {step.content}
        </div>
      ))}
      {attempted && problem && <Problem>{problem}</Problem>}
      <SendError error={error} />
      <div className="flex flex-col gap-3">
        <BigButton type="submit" disabled={pending}>
          {pending ? text.confirm.sending : send}
        </BigButton>
        {onCancel && (
          <BigButton variant="secondary" disabled={pending} onClick={onCancel}>
            {text.steps.cancel}
          </BigButton>
        )}
      </div>
    </form>
  )
}

interface SelectFieldProps<T extends string> {
  label: string
  options: readonly T[]
  labels: Record<T, string>
  /** El text de l'opció buida, mentre no n'ha triat cap */
  placeholder: string
  value: T | undefined
  onChange: (value: T) => void
}

export function SelectField<T extends string>({ label, options, labels, placeholder, value, onChange }: SelectFieldProps<T>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <Select
        id={id}
        className="mt-2 h-auto min-h-14 w-full px-4 text-portal"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value as T)}
      >
        <option value="" disabled>{placeholder}</option>
        {options.map((option) => (
          <option key={option} value={option}>{labels[option]}</option>
        ))}
      </Select>
    </div>
  )
}
