/** Part del participant i la família de l'API simulada. Les cites, els imprevistos i el registre són a `state.ts`. */
import type { ISODateTime } from '@/api/contract'
import type { PortalPermission, PortalSession } from '@/api/portal-contract'
import portalJson from './data/portal.json'
import { MockApiError } from './errors'

interface Account extends Pick<PortalSession, 'kind' | 'label' | 'participant_id' | 'permissions'> {
  /** És també el codi d'entrada. */
  id: string
}
interface AccessEntry {
  at: ISODateTime
  participant_id: string
  actor: string
  kind: 'login'
  detail: string | null
}

const ALL_PERMISSIONS: PortalPermission[] = ['view_agenda', 'receive_reminders', 'manage_appointments']

const initialState = () => ({
  // El participant ho pot fer tot amb les seves dades: a les dades només hi ha els permisos dels familiars.
  accounts: structuredClone(portalJson.accounts).map(
    (account) => ({ permissions: [...ALL_PERMISSIONS], ...account }) as Account,
  ),
  access_log: [] as AccessEntry[],
})

/** El que necessita de la resta de l'API simulada. */
export interface PortalContext {
  now: ISODateTime
  accountId: () => string | null
  setAccountId: (id: string | null) => void
}

export function createPortalApi(context: PortalContext) {
  const { now } = context
  let state = initialState()

  /** Es llegeix a cada petició: treure un permís o l'accés té efecte al moment. */
  const account = (): Account => {
    const found = state.accounts.find((item) => item.id === context.accountId())
    if (!found) throw new MockApiError(401, 'unauthorized', 'Cal entrar per continuar.')
    return found
  }

  const session = (): PortalSession => {
    const { id, kind, label, participant_id, permissions } = account()
    return { account_id: id, kind, label, participant_id, permissions: [...permissions], now, logged_in_at: now }
  }

  const login = (body: { code: string; password: string }): PortalSession => {
    const code = String(body.code ?? '').replace(/\s/g, '').toUpperCase()
    const found = state.accounts.find((item) => item.id === code)
    if (!found || body.password !== portalJson.password) {
      throw new MockApiError(401, 'unauthorized', 'El codi o la contrasenya no són correctes.')
    }
    context.setAccountId(found.id)
    state.access_log.unshift({
      at: now, participant_id: found.participant_id, actor: found.label, kind: 'login', detail: null,
    })
    return session()
  }

  const logout = (): { ok: true } => {
    context.setAccountId(null)
    return { ok: true }
  }

  const reset = () => {
    state = initialState()
  }

  return { login, logout, session, reset }
}

export type PortalApi = ReturnType<typeof createPortalApi>
