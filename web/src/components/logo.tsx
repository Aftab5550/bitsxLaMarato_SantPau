import { ca } from '@/i18n/ca'

/** Compacte, només el símbol. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="6" className="fill-brand" />
        <path
          d="M9 19l4.5-5 4 4L23 12"
          className="fill-none stroke-white"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className={compact ? 'sr-only' : undefined}>
        <p className="text-item">{ca.app.name}</p>
        <p className="text-small text-ink-soft">{ca.app.unit}</p>
      </div>
    </div>
  )
}
