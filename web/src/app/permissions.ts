/**
 * Permisos per rol (apartat 5 del document de disseny). Serveixen per amagar el que no toca:
 * la barrera real la posa el backend.
 */
import type { Role, User } from '@/api/contract'

export type View =
  | 'control' | 'agenda' | 'incidents' | 'participants' | 'doctors' | 'capacity' | 'my_day' | 'studies' | 'audit' | 'chat'

export type Action =
  | `view:${View}`
  | 'incident:decide'
  | 'incident:remind'
  | 'appointment:move'
  | 'availability:edit'
  | 'participant:review'
  | 'visit:validate'
  | 'study:import'
  | 'messages:view'
  | 'messages:answer'
  | 'doctors:manage'

/** Grup de recursos (NPS, RM…) sobre el qual s'actua. */
export interface Target {
  group?: string
}

const ALLOWED: Record<Role, readonly Action[]> = {
  coordinacio: [
    'view:control', 'view:agenda', 'view:incidents', 'view:participants', 'view:doctors', 'view:capacity', 'view:studies', 'view:audit', 'view:chat',
    'incident:decide', 'incident:remind', 'appointment:move', 'availability:edit', 'participant:review', 'study:import',
    'messages:view', 'messages:answer',
    'doctors:manage',
  ],
  responsable_seccio: [
    'view:control', 'view:agenda', 'view:incidents', 'view:participants', 'view:capacity', 'view:audit', 'view:chat',
    'availability:edit',
  ],
  professional: ['view:my_day', 'view:agenda', 'view:participants', 'visit:validate', 'messages:view', 'messages:answer'],
  direccio: [
    'view:control', 'view:agenda', 'view:incidents', 'view:participants', 'view:doctors', 'view:capacity', 'view:studies', 'view:audit', 'view:chat',
    'doctors:manage', 'messages:view',
  ],
}

export function can(user: Pick<User, 'role' | 'groups'>, action: Action, target: Target = {}): boolean {
  if (!ALLOWED[user.role].includes(action)) return false
  if (action === 'availability:edit' && user.role === 'responsable_seccio') {
    // Sense grup concret, la pregunta és si en pot editar algun.
    return target.group === undefined ? user.groups.length > 0 : user.groups.includes(target.group)
  }
  return true
}

/** Què ensenya l'agenda: cada responsable, la seva secció; cada professional, la seva. */
export function canSeeResource(
  user: Pick<User, 'role' | 'groups' | 'resource_id'>,
  resource: { id: string; group: string },
): boolean {
  if (user.role === 'professional') return resource.id === user.resource_id
  if (user.role === 'responsable_seccio') return user.groups.includes(resource.group)
  return true
}
