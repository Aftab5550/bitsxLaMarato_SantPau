import { useEffect, useRef } from 'react'

export const CONTENT_ID = 'contingut'

/** Quan el que tenia el focus desapareix, el teclat i els lectors de pantalla segueixen des del contingut. */
export const focusContent = () => document.getElementById(CONTENT_ID)?.focus()

/** Porta el focus al contingut quan canvia el valor, però no en obrir la pantalla. */
export function useFocusOnChange(value: unknown) {
  const previous = useRef(value)
  useEffect(() => {
    if (previous.current === value) return
    previous.current = value
    focusContent()
  }, [value])
}
