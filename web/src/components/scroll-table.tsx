import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Taula que es desplaça per dins, amb la capçalera sempre a la vista.
 * Va dins d'una `Screen fit`: ocupa el que necessita i només es redueix si no hi cap.
 */
export function ScrollTable({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        // L'ombra fa de vora: en una taula, la vora de debò no segueix la capçalera fixa.
        'relative min-h-0 overflow-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-surface [&_thead_th]:shadow-[inset_0_-1px_var(--color-line-strong)]',
        className,
      )}
      {...props}
    />
  )
}
