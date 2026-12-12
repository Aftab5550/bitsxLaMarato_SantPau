import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-control border border-line-strong bg-surface px-3 text-body placeholder:text-ink-soft disabled:bg-unavailable aria-invalid:border-critical'

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn(fieldClass, 'h-9', className)} {...props} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(fieldClass, 'h-9', className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldClass, 'field-sizing-content min-h-14 py-2', className)} {...props} />
}
