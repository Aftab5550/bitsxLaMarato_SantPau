/** Porta la pantalla fins a l'element i li dona el focus. Qui ha demanat menys moviment hi va de cop. */
export function bringIntoView(element: HTMLElement | null) {
  if (!element) return
  element.focus({ preventScroll: true })
  // jsdom no en té.
  element.scrollIntoView?.({ behavior: behavior(), block: 'start' })
}

/** Torna a dalt de tot, amb el focus a l'element (el menú). */
export function backToTop(element: HTMLElement | null) {
  element?.focus({ preventScroll: true })
  window.scrollTo({ behavior: behavior(), top: 0 })
}

const behavior = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
