import { ca } from '@/i18n/ca'

/** Usuaris de la demo. El login real el decidirà backend. */
export const DEMO_USERS = Object.entries(ca.login.users).map(([id, text]) => ({ id, ...text }))
