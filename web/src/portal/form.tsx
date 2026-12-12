import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { BigButton, SendError } from './components'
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
    title.current?.focus()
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
