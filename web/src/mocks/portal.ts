/** Part del participant i la família de l'API simulada. Les cites, els imprevistos i el registre són a `state.ts`. */
import type { ActivityGuide, Appointment, AuditEntry, ISODate, ISODateTime, Participant } from '@/api/contract'
import type {
  PortalAgenda, PortalPermission, PortalSession, PortalStep, PortalVisit, PortalVisitState, PortalVisitSummary,
} from '@/api/portal-contract'
import { addMinutes, dayOf, formatDayLong } from '@/lib/dates'
import portalJson from './data/portal.json'
import { invalid, MockApiError, notFound } from './errors'
import type { Data } from './state'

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

const ARRIVE_BEFORE_MIN = 15
const WITH_COMPANION = 'Ha de venir amb el seu acompanyant.'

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
  data: () => Pick<Data, 'agenda' | 'participants' | 'studies'>
  log: (entry: Pick<AuditEntry, 'action' | 'title' | 'detail'> & Partial<AuditEntry>) => void
  updateAppointment: (id: string, change: (appointment: Appointment) => void) => void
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

  const require = (permission: PortalPermission): Account => {
    const found = account()
    if (found.permissions.includes(permission)) return found
    throw new MockApiError(403, 'forbidden', `${found.participant_id} no li ha donat permís per fer això.`)
  }

  /** Queda al registre de la web professional, amb qui ho ha fet. */
  const record = (entry: Pick<AuditEntry, 'action' | 'title' | 'detail'> & Partial<AuditEntry>) => {
    const { label, participant_id } = account()
    context.log({ at: now, actor: label, actor_kind: 'participant', affects: [participant_id], ...entry })
  }

  // ---------- Visites ----------

  const participantOf = ({ participant_id }: Account): Participant =>
    context.data().participants.find((item) => item.id === participant_id)!

  const studyOf = (who: Account) => {
    const { study_id } = participantOf(who)
    return context.data().studies.find((item) => item.id === study_id)!
  }

  const appointmentsOf = ({ participant_id }: Account): Appointment[] =>
    context.data().agenda.appointments
      .filter((item) => item.participant_id === participant_id)
      .sort((a, b) => a.start.localeCompare(b.start))

  /** Les proves d'un dia. Les anul·lades no compten, tret que ho estiguin totes. */
  const dayAppointments = (who: Account, date: ISODate): Appointment[] => {
    const all = appointmentsOf(who).filter((item) => dayOf(item.start) === date)
    const live = all.filter((item) => item.status !== 'cancelled')
    return live.length > 0 ? live : all
  }

  const stateOf = (items: readonly Appointment[]): PortalVisitState => {
    if (items.every((item) => item.status === 'cancelled')) return 'cancelled'
    if (items.every((item) => item.status === 'done')) return 'done'
    if (items.some((item) => item.status === 'done' || item.status === 'in_progress')) return 'in_progress'
    if (items.some((item) => item.conflict)) return 'under_review'
    if (items.some((item) => item.change_requested)) return 'change_requested'
    return items.every((item) => item.participant_confirmed) ? 'confirmed' : 'to_confirm'
  }

  const buildingOf = (item: Appointment): 'A' | 'B' =>
    context.data().agenda.resources.find((resource) => item.resource_ids.includes(resource.id))!.building

  const summaryOf = (who: Account, date: ISODate): PortalVisitSummary => {
    const items = dayAppointments(who, date)
    const first = items[0]!
    const sameVisit = appointmentsOf(who).filter(
      (item) => item.visit_id === first.visit_id && (item.status !== 'cancelled' || dayOf(item.start) === date),
    )
    const days = [...new Set(sameVisit.map((item) => dayOf(item.start)))]
    const state = stateOf(items)
    const manages = who.permissions.includes('manage_appointments') && first.start > now
    return {
      date,
      visit_name: studyOf(who).visits.find((visit) => visit.id === first.visit_id)?.name ?? '',
      day_number: days.indexOf(date) + 1,
      day_count: days.length,
      arrival: addMinutes(first.start, -ARRIVE_BEFORE_MIN),
      ends_at: items.reduce((last, item) => (item.end > last ? item.end : last), first.end),
      buildings: [...new Set(items.map(buildingOf))],
      state,
      can_confirm: manages && state === 'to_confirm',
      can_request: manages && ['to_confirm', 'confirmed', 'under_review'].includes(state),
    }
  }

  const guideOf = (who: Account, item: Appointment): ActivityGuide => {
    const study = studyOf(who)
    const guide = study.participant_guide?.[item.activity_id]
    if (!guide) {
      const name = study.activities.find((activity) => activity.id === item.activity_id)?.name ?? 'Prova de l’estudi'
      return { name, what: 'L’equip li explicarà la prova.', before: [], bring: [], companion: '', after: [] }
    }
    const needsCompanion = item.activity_id === 'A04' && participantOf(who).needs_companion_for_memory_tests
    return needsCompanion ? { ...guide, companion: WITH_COMPANION } : guide
  }

  const visitOf = (who: Account, date: ISODate): PortalVisit => {
    const items = dayAppointments(who, date)
    if (items.length === 0) throw notFound('No té cap visita aquest dia.')
    const summary = summaryOf(who, date)
    return structuredClone({
      ...summary,
      steps: items.map(
        (item): PortalStep => ({
          start: item.start, end: item.end, building: buildingOf(item), guide: guideOf(who, item),
        }),
      ),
      confirmed: summary.state === 'confirmed' ? items[0]!.participant_confirmed! : null,
      request: null,
    })
  }

  const visits = (): PortalAgenda => {
    const who = require('view_agenda')
    const dates = [...new Set(appointmentsOf(who).map((item) => dayOf(item.start)))]
    const summaries = dates.map((date) => summaryOf(who, date))
    const next = summaries.find((item) => item.state !== 'done' && item.state !== 'cancelled')
    const protocol = [...studyOf(who).visits].sort((a, b) => a.order - b.order)
    const position = next ? protocol.findIndex((item) => item.name === next.visit_name) : -1
    return {
      stage: position >= 0 ? { position: position + 1, total: protocol.length, name: protocol[position]!.name } : null,
      visits: summaries,
    }
  }

  const visit = (date: ISODate): PortalVisit => visitOf(require('view_agenda'), date)

  /** Val per a totes les proves del dia. No puja `agenda_version`: l'agenda no canvia i caducarien les alternatives. */
  const setConfirmed = (who: Account, date: ISODate, confirmed: Appointment['participant_confirmed']) => {
    for (const { id } of dayAppointments(who, date)) {
      context.updateAppointment(id, (appointment) => {
        appointment.participant_confirmed = confirmed
      })
    }
    return visitOf(who, date)
  }

  const confirm = (date: ISODate): PortalVisit => {
    const who = require('manage_appointments')
    if (!visitOf(who, date).can_confirm) throw invalid('Aquesta visita no es pot confirmar ara.')
    record({
      action: 'visit_confirmed', title: 'Visita confirmada pel participant', detail: `Vindrà ${formatDayLong(date)}`,
    })
    return setConfirmed(who, date, { by: who.label, at: now })
  }

  const unconfirm = (date: ISODate): PortalVisit => {
    const who = require('manage_appointments')
    if (visitOf(who, date).state !== 'confirmed') throw invalid('Aquesta visita no està confirmada.')
    record({
      action: 'visit_unconfirmed', title: 'El participant ha desfet la confirmació', detail: `Visita de ${formatDayLong(date)}`,
    })
    return setConfirmed(who, date, null)
  }

  const reset = () => {
    state = initialState()
  }

  return { login, logout, session, visits, visit, confirm, unconfirm, reset }
}

export type PortalApi = ReturnType<typeof createPortalApi>
