import { ca } from '@/i18n/ca'

/**
 * Els participants i els estudis es llisten pel nom (`names`: identificador i text visible).
 * La resta són cites i es compten: el seu codi no diu res a qui ho llegeix.
 */
export function affectsText(affects: readonly string[], names: ReadonlyMap<string, string>): string {
  const listed = affects.flatMap((id) => names.get(id) ?? [])
  const appointments = affects.length - listed.length
  return [...listed, ...(appointments > 0 ? [ca.audit.appointments(appointments)] : [])].join(', ')
}
