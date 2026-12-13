import { Check, Clock, Phone, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type AppointmentTone = 'scheduled' | 'confirmed' | 'conflict' | 'proposed' | 'done' | 'request'

const TONES: Record<AppointmentTone, string> = {
  scheduled: 'border-info bg-info-bg text-ink',
  confirmed: 'border-brand bg-brand-soft text-ink',
  conflict: 'border-critical bg-critical-bg text-critical',
  proposed: 'border-dashed border-pending bg-pending-bg text-pending',
  done: 'border-line-strong bg-unavailable text-ink-soft',
  request: 'border-pending bg-pending-bg text-pending',
}

/** Els estats que demanen atenció, o que ja no en demanen, porten icona a més del color. */
const ICONS: Partial<Record<AppointmentTone, LucideIcon>> = { conflict: TriangleAlert, request: Clock, done: Check }

interface AppointmentBlockProps extends Omit<ComponentProps<'button'>, 'title'> {
  tone: AppointmentTone
  title: string
  /** Sense detall, el bloc és d'una línia. */
  detail?: string
  /** Descripció completa per a lectors de pantalla: inclou l'estat, que visualment és el color. */
  description: string
  selected?: boolean
  /** Hi ha un pacient triat i aquesta cita no és seva. */
  dimmed?: boolean
  /** Cita del pacient triat. */
  highlighted?: boolean
  /** Identificador per arrossegar la cita a un altre dia o recurs. */
  dragId?: string
  /** Cita telefònica: porta la icona del telèfon. */
  phone?: boolean
}

export function AppointmentBlock({
  tone, title, detail, description, selected = false, dimmed = false, highlighted = false, dragId, phone = false, className, ...props
}: AppointmentBlockProps) {
  const Icon = ICONS[tone]
  return (
    <button
      type="button"
      aria-label={phone ? `${description} Telefònica.` : description}
      aria-pressed={selected}
      title={phone ? `${description} Telefònica.` : description}
      className={cn(
        '@container relative flex h-11 min-w-0 flex-col justify-center overflow-hidden rounded-block border border-l-4 px-1.5 text-left text-mini',
        TONES[tone],
        selected && 'ring-1 ring-current',
        dimmed && 'opacity-45 saturate-50',
        highlighted && 'z-20 font-semibold shadow-md ring-2 ring-brand-action',
        dragId && 'cursor-grab active:cursor-grabbing',
        className,
      )}
      draggable={dragId ? true : undefined}
      onDragStart={
        dragId
          ? (event) => {
              event.dataTransfer.setData('text/x-cita', dragId)
              event.dataTransfer.effectAllowed = 'move'
            }
          : undefined
      }
      {...props}
    >
      <span className="flex w-full min-w-0 items-center gap-0.5">
        {phone && <Phone className="size-2.5 shrink-0" strokeWidth={2.5} aria-hidden />}
        <span className="truncate">{title}</span>
      </span>
      {detail && <span className="w-full truncate">{detail}</span>}
      {/* En una cita curta no hi cap: l'estat és a la descripció i al panell. */}
      {Icon && <Icon className="absolute top-1 right-1 hidden size-3 @min-[64px]:block" strokeWidth={2.5} aria-hidden />}
    </button>
  )
}
