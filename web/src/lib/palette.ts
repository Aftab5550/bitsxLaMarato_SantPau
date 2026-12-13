import { useSyncExternalStore } from 'react'

/** Els colors de cada paleta són a index.css, a `[data-palette]`. */
export const PALETTES = [
  { id: 'estandard', name: 'Estàndard', detail: 'Els colors habituals' },
  { id: 'vermell-verd', name: 'Vermell i verd', detail: 'Si es confonen el vermell i el verd (protanopia i deuteranopia)' },
  { id: 'blau-groc', name: 'Blau i groc', detail: 'Si es confonen el blau i el groc (tritanopia)' },
  { id: 'contrast', name: 'Alt contrast', detail: 'Gairebé blanc i negre, si no es distingeixen els colors' },
] as const

export type PaletteId = (typeof PALETTES)[number]['id']

const STORAGE_KEY = 'paleta-colors'
const listeners = new Set<() => void>()

function stored(): PaletteId {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return PALETTES.find(({ id }) => id === value)?.id ?? 'estandard'
  } catch {
    return 'estandard'
  }
}

let current: PaletteId = 'estandard'

function apply(next: PaletteId) {
  current = next
  if (next === 'estandard') delete document.documentElement.dataset.palette
  else document.documentElement.dataset.palette = next
  for (const listener of listeners) listener()
}

/** Abans de pintar res: la paleta que es va triar en aquest aparell. */
export const restorePalette = () => apply(stored())

export function setPalette(next: PaletteId) {
  try { localStorage.setItem(STORAGE_KEY, next) } catch { /* sense emmagatzematge */ }
  apply(next)
}

export function usePalette(): PaletteId {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
}
