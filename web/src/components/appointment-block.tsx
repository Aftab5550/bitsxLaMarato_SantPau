import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type AppointmentTone = 'scheduled' | 'confirmed' | 'conflict' | 'proposed' | 'done'

const TONES: Record<AppointmentTone, string> = {
  scheduled: 'border-info bg-info-bg text-ink',
  confirmed: 'border-brand bg-brand-soft text-ink',
  conflict: 'border-critical bg-critical-bg text-critical',
  proposed: 'border-dashed border-pending bg-pending-bg text-pending',
  done: 'border-line-strong bg-unavailable text-ink-soft',
}

interface AppointmentBlockProps extends Omit<ComponentProps<'button'>, 'title'> {
  tone: AppointmentTone
  title: string
  detail: string
  /** Descripció completa per a lectors de pantalla: inclou l'estat, que visualment és el color. */
  description: string
  selected?: boolean
}

export function AppointmentBlock({
  tone, title, detail, description, selected = false, className, ...props
}: AppointmentBlockProps) {
  return (
    <button
      type="button"
      aria-label={description}
      aria-pressed={selected}
      title={description}
      className={cn(
        'flex h-11 min-w-0 flex-col justify-center overflow-hidden rounded-block border border-l-4 px-2 text-left text-mini',
        TONES[tone],
        selected && 'ring-1 ring-current',
        className,
      )}
      {...props}
    >
      <span className="w-full truncate">{title}</span>
      <span className="w-full truncate">{detail}</span>
    </button>
  )
}
