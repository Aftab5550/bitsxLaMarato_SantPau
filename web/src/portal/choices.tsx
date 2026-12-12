interface ChoicesProps<T extends string> {
  name: string
  label: string
  options: readonly T[]
  labels: Record<T, string>
  value: T | undefined
  onChange: (value: T) => void
}

/** Una sola opció. `label` és la pregunta, per als lectors de pantalla. */
export function Choices<T extends string>({ name, label, options, labels, value, onChange }: ChoicesProps<T>) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <Choice
          key={option}
          type="radio"
          name={name}
          label={labels[option]}
          checked={value === option}
          onChange={() => onChange(option)}
        />
      ))}
    </fieldset>
  )
}

interface ChoiceProps {
  type: 'radio' | 'checkbox'
  name?: string
  label: string
  checked: boolean
  onChange: () => void
}

/** Tota la fila es pot tocar. */
export function Choice({ label, ...input }: ChoiceProps) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-4 rounded-control border border-field px-4 py-3 font-semibold has-checked:border-brand-action has-checked:bg-brand-soft has-checked:ring-1 has-checked:ring-brand-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-action">
      <input {...input} className="size-6 shrink-0 accent-brand-action outline-none" />
      <span className="min-w-0">{label}</span>
    </label>
  )
}
