import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-control px-3.5 text-item whitespace-nowrap transition-colors disabled:cursor-not-allowed [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-brand-action text-white hover:bg-brand-strong active:bg-brand-strong disabled:bg-unavailable disabled:text-ink-soft',
        secondary:
          'border border-line-strong bg-surface text-ink hover:bg-page active:bg-unavailable disabled:bg-unavailable disabled:text-ink-soft',
        quiet:
          'text-brand-action hover:bg-brand-soft hover:text-brand-strong active:bg-brand-soft disabled:bg-transparent disabled:text-ink-soft',
        danger:
          'border border-critical bg-surface text-critical hover:bg-critical-bg active:bg-critical-bg disabled:border-line-strong disabled:bg-unavailable disabled:text-ink-soft',
      },
    },
    defaultVariants: { variant: 'primary' },
  },
)

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>
type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, asChild = false, type = 'button', ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant }), className)
  if (asChild) return <Slot.Root className={classes} {...props} />
  return <button type={type} className={classes} {...props} />
}
