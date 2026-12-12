import type { ReactNode } from 'react'

/** Parelles etiqueta i valor dels panells laterals. */
export function DetailList({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="flex flex-col gap-3 short:gap-1.5">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-small text-ink-soft">{item.label}</dt>
          <dd className="text-item">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
