/** "P001, P003 i P004" */
export function formatList(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} i ${items.at(-1)}`
}

/** Per comparar cerques: sense accents ni majúscules. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/·/g, '').toLowerCase().trim()
}

/** "Ressonància" → "ressonància", però "PET tau" i "RM 1" es queden igual. */
export function lowerFirst(text: string): string {
  return /^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text
}

/** Primera lletra en majúscula, per a dates que comencen una línia. */
export function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
