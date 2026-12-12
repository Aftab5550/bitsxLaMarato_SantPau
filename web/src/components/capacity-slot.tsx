import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'

const TONES = {
  used: 'border-brand bg-brand-soft text-brand-strong',
  risk: 'border-critical bg-critical-bg text-critical',
  free: 'border-dashed border-line-strong bg-surface text-ink-soft',
}

/** Un forat on hi cap una prova sencera. */
export function CapacitySlot({ state, label }: { state: keyof typeof TONES; label?: string }) {
  return (
    <span
      className={cn(
        'flex h-7 items-center justify-center truncate rounded-block border px-2 text-small font-semibold',
        TONES[state],
      )}
    >
      {state === 'free' ? ca.capacity.free : label}
      {state === 'risk' && <span className="sr-only">, {ca.capacity.atRisk}</span>}
    </span>
  )
}
