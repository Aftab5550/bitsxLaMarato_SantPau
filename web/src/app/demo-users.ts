import { ca } from '@/i18n/ca'

/** Rols que poden entrar: els tres de gestió i un professional, que només veu el seu dia. */
const ENTRY_ROLES = ['direccio', 'resp-nps', 'coordinacio', 'neu01'] as const

/** Usuaris de la demo. El login real el decidirà backend. */
export const DEMO_USERS = ENTRY_ROLES.map((id) => ({ id, ...ca.login.users[id] }))

/** Persones fictícies de cada rol, per mostrar-ne el nom a dalt a la dreta. */
export const PERSON_OF: Record<string, string> = {
  coordinacio: 'Marta Ferrer',
  'resp-nps': 'Dr. Jordi Casals',
  direccio: 'Dra. Núria Bosch',
  neu01: 'Dra. Laia Martí',
}
