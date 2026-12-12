import { useCallback, useEffect, useRef, useState } from 'react'

const WAIT_MS = 600

interface AutosaveOptions<T> {
  initial: T
  save: (value: T) => Promise<unknown>
}

/**
 * Desa sol quan es deixa d'escriure i en sortir de la pantalla.
 * `flush` desa ara mateix el que quedi, per exemple abans de validar.
 */
export function useAutosave<T>({ initial, save }: AutosaveOptions<T>) {
  const [value, setValue] = useState(initial)
  const latest = useRef(initial)
  const unsaved = useRef<T | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latestSave = useRef(save)
  useEffect(() => {
    latestSave.current = save
  })

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const pending = unsaved.current
    if (pending === null) return
    unsaved.current = null
    try {
      await latestSave.current(pending)
    } catch (error) {
      // Encara no s'ha desat. Si mentrestant s'ha escrit més, val el més nou.
      unsaved.current ??= pending
      throw error
    }
  }, [])
  // L'error el mostra qui té la mutació.
  const flushQuietly = useCallback(() => void flush().catch(() => undefined), [flush])

  /** Rep sempre el darrer valor: pot haver canviat mentre s'esperava l'API. */
  const change = (update: (current: T) => T) => {
    const next = update(latest.current)
    latest.current = next
    setValue(next)
    unsaved.current = next
    clearTimeout(timer.current)
    timer.current = setTimeout(flushQuietly, WAIT_MS)
  }

  useEffect(() => flushQuietly, [flushQuietly])

  return { value, change, flush }
}
