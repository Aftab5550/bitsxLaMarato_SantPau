export type ApiMode = 'mock' | 'real'

/** Per defecte, API simulada. Només "real" la desactiva. */
export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'real' ? 'real' : 'mock'
export const API_URL: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
