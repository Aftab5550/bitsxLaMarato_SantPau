import { useSyncExternalStore } from 'react'

/**
 * Petit magatzem en memòria per a les funcions noves de la demo (registre de visites,
 * metges, històric d'imprevistos...). Es manté mentre la pàgina està oberta.
 */
const resets = new Set<() => void>()

/** Torna totes les dades d'aquesta pàgina a com eren al principi. */
export const resetStores = () => {
  for (const reset of resets) reset()
}

export function createStore<T>(initial: T) {
  let state = initial
  const listeners = new Set<() => void>()
  resets.add(() => {
    state = initial
    for (const listener of listeners) listener()
  })
  return {
    get: () => state,
    set: (next: T | ((current: T) => T)) => {
      state = typeof next === 'function' ? (next as (current: T) => T)(state) : next
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function useStore<T>(store: ReturnType<typeof createStore<T>>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}
