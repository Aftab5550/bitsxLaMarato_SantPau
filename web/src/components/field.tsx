import { useId, type ReactNode } from 'react'

interface FieldProps {
  label: string
  hint?: string
  error?: string | null
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode
}

/** Etiqueta, ajuda i error lligats al control, per a lectors de pantalla. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const message = error ?? hint
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-small font-semibold">
        {label}
      </label>
      {children({ id, 'aria-describedby': message ? `${id}-m` : undefined, 'aria-invalid': error ? true : undefined })}
      {message && (
        <p id={`${id}-m`} className={`mt-1 text-small ${error ? 'text-critical' : 'text-ink-soft'}`}>
          {message}
        </p>
      )}
    </div>
  )
}
