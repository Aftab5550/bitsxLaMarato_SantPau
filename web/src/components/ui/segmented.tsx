import { ToggleGroup } from 'radix-ui'
import { cn } from '@/lib/utils'

interface SegmentedProps<T extends string> {
  label: string
  options: readonly { value: T; label: string }[]
  /** null = encara no s'ha triat res */
  value: T | null
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
}

/** Tria única entre poques opcions: Dia / Setmana, Segueix actiu / Resolt. */
export function Segmented<T extends string>({ label, options, value, onChange, disabled, className }: SegmentedProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value ?? ''}
      disabled={disabled}
      // Radix envia '' en desmarcar l'opció activa: aquí sempre en queda una.
      onValueChange={(next) => next && onChange(next as T)}
      className={cn('inline-flex h-9 rounded-control border border-line-strong bg-surface', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className="border-l border-line-strong px-3.5 text-item text-ink-soft first:rounded-l-[5px] first:border-l-0 last:rounded-r-[5px] hover:bg-page disabled:cursor-not-allowed data-[state=on]:bg-brand-soft data-[state=on]:text-brand-strong"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
