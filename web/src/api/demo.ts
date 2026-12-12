import { API_MODE } from './config'

/** Hi ha dades d'exemple i menú de demo: amb MSW o amb el servidor de demo (`npm run demo`). */
export const IS_DEMO: boolean = API_MODE === 'mock' || import.meta.env.VITE_DEMO === 'true'
