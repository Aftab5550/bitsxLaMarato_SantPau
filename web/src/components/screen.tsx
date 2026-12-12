import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'

interface ScreenProps {
  /** Títol de la pestanya del navegador. */
  name: string
  children: ReactNode
  /** Contingut del panell lateral dret. */
  panel?: ReactNode
  panelLabel?: string
  panelWidth?: 320 | 344 | 360
  /** Barra inferior fixa, per a les accions de la pantalla. */
  footer?: ReactNode
  /** La pantalla cap a la finestra: si falta alçada, es desplaça una part de dins i no tot el contingut. */
  fit?: boolean
}

/** Marc de cada pantalla: contingut, panell lateral i barra d'accions, cada un amb el seu desplaçament. */
export function Screen({ name, children, panel, panelLabel, panelWidth = 344, footer, fit = false }: ScreenProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <title>{`${name} | ${ca.app.name}`}</title>
      <div className="flex min-h-0 flex-1">
        <main
          className={cn(
            'relative min-w-0 flex-1 overflow-y-auto px-8 py-6 short:py-4 print:overflow-visible',
            fit && 'flex flex-col print:block',
          )}
        >
          {children}
        </main>
        {panel && (
          <aside
            aria-label={panelLabel}
            style={{ width: panelWidth }}
            className="relative shrink-0 overflow-y-auto border-l border-line bg-page p-6 short:py-4"
          >
            {panel}
          </aside>
        )}
      </div>
      {footer && <div className="shrink-0 border-t border-line bg-page px-8 py-4 short:py-2.5 print:hidden">{footer}</div>}
    </div>
  )
}

interface ScreenTitleProps {
  children: ReactNode
  detail?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
  className?: string
}

export function ScreenTitle({ children, detail, actions, back, className }: ScreenTitleProps) {
  return (
    <header className={cn('mb-6 short:mb-3', className)}>
      {back && (
        <Link
          to={back.to}
          className="mb-1 inline-flex items-center gap-1 rounded-block text-small font-semibold text-brand-action hover:text-brand-strong"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex min-h-9 items-center justify-between gap-6">
        <h1 className="text-screen">{children}</h1>
        {actions && <div className="flex shrink-0 gap-3">{actions}</div>}
      </div>
      {detail && <p className="mt-1 text-ink-soft">{detail}</p>}
    </header>
  )
}
