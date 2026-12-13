/** Part del participant i la família de l'API simulada. Les cites, els imprevistos i el registre són a `state.ts`. */
import type {
  ActivityGuide, Alternative, Appointment, AuditEntry, Incident, ISODate, ISODateTime, Participant, ParticipantMessage,
  PendingMessages,
} from '@/api/contract'
import type {
  AccessEvent, Device, DeviceOrigin, DeviceType, DiaryEntry, DiaryTopic, DocumentType, Family, FaqEntry, Medication,
  NewDevice, NewDiaryEntry, NewPatientDocument, NewPortalRequest, NewQuestion, NewRelative, PatientDocument, PortalAgenda,
  PortalDocument, PortalNotice, PortalPermission, PortalRequest, PortalSession, PortalStep, PortalVisit, PortalVisitState,
  PortalVisitSummary, Question, QuestionTopic, Relation, Relative, RequestKind, RequestPreferences, RequestReason, Review,
  Severity, StudyStage, TeamContact, Trial,
} from '@/api/portal-contract'
import {
  addDays, addMinutes, dayOf, daysBetween, formatDayLong, formatOfDay, formatTime, isoWeekday, weekdayName,
} from '@/lib/dates'
import { formatList } from '@/lib/text'
import type { Action } from '@/app/permissions'
import portalJson from './data/portal.json'
import requestW4Json from './data/request-w4.json'
import { invalid, MockApiError, notFound } from './errors'
import type { Data } from './state'

interface Account extends Pick<PortalSession, 'kind' | 'label' | 'participant_id' | 'permissions'> {
  /** És també el codi d'entrada. */
  id: string
  /** Només els familiars */
  relation?: Relation
  name?: string
  phone?: string
  emergency?: boolean
}
/** Dos familiars poden tenir la mateixa etiqueta: per saber qui ha entrat cal el compte. */
type AccessEntry = AccessEvent & { participant_id: string; actor_id: string }

const ALL_PERMISSIONS: PortalPermission[] = ['view_agenda', 'receive_reminders', 'manage_appointments']
const PERMISSION_TEXT: Record<PortalPermission, string> = {
  view_agenda: 'veure l’agenda', receive_reminders: 'rebre recordatoris', manage_appointments: 'gestionar les cites',
}
const RELATION_TEXT: Record<Relation, string> = {
  daughter: 'Filla', son: 'Fill', partner: 'Parella', sibling: 'Germà o germana', carer: 'Persona cuidadora',
  other: 'Familiar o amistat',
}

const ARRIVE_BEFORE_MIN = 15
const WITH_COMPANION = 'Ha de venir amb el seu acompanyant.'

const NOTE_MAX = 500
const TEXT_MAX = 1000
const TOPICS: DiaryTopic[] = [
  'sleep', 'memory', 'mood', 'fall', 'headache', 'dizziness', 'new_medication', 'emergency', 'other',
]
const SEVERITIES: Severity[] = ['mild', 'moderate', 'severe']
/** El diari i les consultes són només del participant. */
const PRIVATE_NOTICES: PortalNotice['kind'][] = [
  'question_answered', 'diary_reviewed', 'document_reviewed', 'device_accepted',
]
const NAME_MAX = 80
const QUESTION_TOPICS: QuestionTopic[] = ['visit', 'medication', 'study', 'illness', 'other']
const DOCUMENT_TYPES: DocumentType[] = [
  'report', 'prescription', 'blood_test', 'imaging', 'medication_list', 'specialist', 'other',
]
const DEVICE_TYPES: DeviceType[] = ['watch', 'band', 'tablet', 'blood_pressure', 'pill_box', 'other']
const DEVICE_ORIGINS: DeviceOrigin[] = ['own', 'team']
const TEAM_CONTACTS: TeamContact[] = ['unit', 'coordination']
const PARTS: RequestPreferences['part'][] = ['early', 'late', 'any']

const KIND_TITLE: Record<RequestKind, string> = {
  change_day: 'canviar la visita', change_time: 'canviar l’hora de la visita', cancel: 'anul·lar la visita',
}
const REASON_TEXT: Record<RequestReason, string> = {
  ill: 'es troba malament', other_appointment: 'té una altra cita', companion: 'l’acompanyant no pot venir', other: 'un altre motiu',
}
const PART_TEXT: Record<RequestPreferences['part'], string> = {
  early: ', abans de les 11.00', late: ', després de les 11.00', any: '',
}

/** Com surt la petició al Centre de control. La nota es llegeix dins de l'imprevist. */
export const describeRequest = (participantId: string, request: NewPortalRequest & { appointment_name?: string | null }) => {
  const { weekdays, part } = request.preferences ?? { weekdays: [], part: 'any' as const }
  const days = weekdays.length > 0 ? formatList(weekdays.map(weekdayName)) : 'qualsevol dia'
  const asks = request.preferences && (weekdays.length > 0 || part !== 'any')
  return {
    title: `${participantId} demana ${KIND_TITLE[request.kind]} ${formatOfDay(request.visit_date)}`,
    detail: `${request.appointment_name ? `Només la prova «${request.appointment_name}». ` : ''}Motiu: ${REASON_TEXT[request.reason]}.${asks ? ` Li va bé ${days}${PART_TEXT[part]}.` : ''}`,
  }
}

/**
 * Les alternatives que el motor va calcular per a la setmana 4 de P001, si la petició és aquesta i les cites
 * segueixen a l'hora de partida. Per a qualsevol altra petició no n'hi ha cap.
 */
export const requestAlternatives = (request: PortalRequest, appointments: readonly Appointment[]): Alternative[] => {
  if (request.kind !== 'change_day') return []
  const weekdays = request.preferences?.weekdays ?? []
  return (structuredClone(requestW4Json) as Alternative[]).flatMap((alternative) => {
    const current = alternative.changes.map((change) =>
      appointments.find(
        (item) =>
          item.participant_id === change.participant_id && item.visit_id === change.visit_id &&
          item.activity_id === change.activity_id && item.start === change.before.start && item.change_requested,
      ),
    )
    const [first] = alternative.changes
    const fits = weekdays.length === 0 || weekdays.includes(isoWeekday(first!.after.start))
    if (!fits || dayOf(first!.before.start) !== request.visit_date || current.includes(undefined)) return []
    const confirmed = current.map((item) => Boolean(item?.participant_confirmed))
    return [{
      ...alternative,
      metrics: { ...alternative.metrics, confirmed_moved: confirmed.filter(Boolean).length },
      changes: alternative.changes.map((change, index) => ({ ...change, was_confirmed: confirmed[index]! })),
    }]
  })
}

/** Escrit tal com ha arribat. Qui el pinta no l'ha de tractar mai com a HTML. */
type StoredMessage = ParticipantMessage & { participant_id: string }
type Kind = ParticipantMessage['kind']

const contentOf = (item: ParticipantMessage): { id: string; reviewed?: Review | null } => {
  switch (item.kind) {
    case 'diary':
      return item.entry
    case 'question':
      return item.question
    case 'document':
      return item.document
    case 'device':
      return item.device
  }
}

/** El que l'equip revisa, i com queda al registre. Sense cap dada de salut. */
const REVIEWED: Record<Exclude<Kind, 'question'>, { notice: PortalNotice['kind']; title: string }> = {
  diary: { notice: 'diary_reviewed', title: 'Anotació del diari revisada' },
  document: { notice: 'document_reviewed', title: 'Document del participant revisat' },
  device: { notice: 'device_accepted', title: 'Dispositiu del participant acceptat' },
}

const describeAccess = (label: string, permissions: readonly PortalPermission[]) =>
  `${label}: ${permissions.length > 0 ? formatList(permissions.map((item) => PERMISSION_TEXT[item])) : 'cap permís'}`

type StoredNotice = Omit<PortalNotice, 'read' | 'sms'> & { participant_id: string; moved_tests?: string[] }

const initialState = () => ({
  // El participant ho pot fer tot amb les seves dades: a les dades només hi ha els permisos dels familiars.
  accounts: structuredClone(portalJson.accounts).map(
    (account) => ({ permissions: [...ALL_PERMISSIONS], ...account }) as Account,
  ),
  access_log: [] as AccessEntry[],
  /** El codi d'algú a qui s'ha tret l'accés no es torna a donar. */
  last_relative: portalJson.accounts.filter((account) => account.kind === 'relative').length,
  /** La darrera, primer. Els recordatoris no hi són: es calculen en llegir-los. */
  notices: [] as StoredNotice[],
  /** Avisos llegits per cada compte */
  read: new Map<string, Set<string>>(),
  /** Diari, consultes, documents i dispositius. El darrer, primer. */
  messages: [] as StoredMessage[],
  /** Codis d'entrada per SMS, per compte. Serveixen un sol cop. */
  sms: new Map<string, string>(),
  sequence: 0,
})

/** El que necessita de la resta de l'API simulada. */
export interface PortalContext {
  now: ISODateTime
  accountId: () => string | null
  setAccountId: (id: string | null) => void
  data: () => Pick<Data, 'agenda' | 'incidents' | 'participants' | 'studies'>
  log: (entry: Pick<AuditEntry, 'action' | 'title' | 'detail'> & Partial<AuditEntry>) => void
  updateAppointment: (id: string, change: (appointment: Appointment) => void) => void
  /** Obre l'imprevist que coordinació ha de decidir. */
  openRequest: (participantId: string, request: PortalRequest, appointments: Appointment[]) => Incident
  /** Permís i nom de l'usuari de la web professional, per a les respostes de l'equip. */
  authorize: (action: Action) => void
  userName: () => string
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
    const bySms = found !== undefined && state.sms.get(found.id) === body.password
    if (!found || (!bySms && body.password !== portalJson.password)) {
      throw new MockApiError(401, 'unauthorized', 'El codi o la contrasenya no són correctes.')
    }
    state.sms.delete(found.id)
    context.setAccountId(found.id)
    recordAccess('login', null)
    return session()
  }

  /** Amb un codi que no existeix respon igual: no diu qui és participant. */
  const smsCode = (body: { code: string }): { example_code: string } => {
    const code = String((body ?? {}).code ?? '').replace(/\s/g, '').toUpperCase()
    if (!code) throw invalid('Cal escriure el codi.')
    const example_code = String(Math.floor(100_000 + Math.random() * 900_000))
    state.sms.set(code, example_code)
    return { example_code }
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

  /** Historial que veu el participant a Família. */
  const recordAccess = (kind: AccessEvent['kind'], detail: string | null) => {
    const { id, label, participant_id } = account()
    state.access_log.unshift({ at: now, participant_id, actor_id: id, actor: label, kind, detail })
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

  const requestsOf = ({ participant_id }: Account): PortalRequest[] =>
    context.data().incidents
      .filter((item) => item.affected_participants.includes(participant_id))
      .flatMap((item) => item.request ?? [])
      .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const isOpen = ({ status }: PortalRequest) => status === 'sent' || status === 'in_review'

  const requestOn = (who: Account, date: ISODate): PortalRequest | null => {
    const own = requestsOf(who).filter((item) => item.visit_date === date)
    return own.find(isOpen) ?? own.at(0) ?? null
  }

  const summaryOf = (who: Account, date: ISODate): PortalVisitSummary => {
    const items = dayAppointments(who, date)
    const first = items[0]!
    const sameVisit = appointmentsOf(who).filter(
      (item) => item.visit_id === first.visit_id && (item.status !== 'cancelled' || dayOf(item.start) === date),
    )
    const days = [...new Set(sameVisit.map((item) => dayOf(item.start)))]
    const state = stateOf(items)
    const request = requestOn(who, date)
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
      can_request: manages && !(request && isOpen(request)) && ['to_confirm', 'confirmed', 'under_review'].includes(state),
    }
  }

  /** El nom de la prova tal com el llegeix el participant. */
  const testName = (item: Appointment): string => {
    const study = context.data().studies.find(({ id }) => id === item.study_id)
    return study?.participant_guide?.[item.activity_id]?.name
      ?? study?.activities.find(({ id }) => id === item.activity_id)?.name ?? 'Prova de l’estudi'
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
          id: item.id, start: item.start, end: item.end, building: buildingOf(item), guide: guideOf(who, item),
        }),
      ),
      confirmed: summary.state === 'confirmed' ? items[0]!.participant_confirmed! : null,
      request: requestOn(who, date),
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
      stages: summaries.length === 0 ? [] : protocol.map(({ id, name }, index): StudyStage => {
        const live = appointmentsOf(who).find((item) => item.visit_id === id && item.status !== 'cancelled')
        return {
          position: index + 1,
          name,
          date: live ? dayOf(live.start) : null,
          state: position < 0 || index < position ? 'done' : index === position ? 'now' : 'next',
        }
      }),
      visits: summaries,
    }
  }

  const visit = (date: ISODate): PortalVisit => visitOf(require('view_agenda'), date)

  /** Val per a totes les proves del dia. No puja `agenda_version`: l'agenda no canvia i caducarien les alternatives. */
  const setConfirmed = (who: Account, date: ISODate, confirmed: Appointment['participant_confirmed']) => {
    for (const { id } of dayAppointments(who, date)) {
      context.updateAppointment(id, (appointment) => {
        appointment.participant_confirmed = confirmed
        // L'agenda de l'equip també ho ensenya.
        if (confirmed && appointment.status === 'scheduled') appointment.status = 'confirmed'
        if (!confirmed && appointment.status === 'confirmed') appointment.status = 'scheduled'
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
    recordAccess('visit_confirmed', `Visita de ${formatDayLong(date)}`)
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

  // ---------- Peticions ----------

  const requests = (): PortalRequest[] => structuredClone(requestsOf(require('view_agenda')))

  const readPreferences = (value: unknown): RequestPreferences => {
    const { weekdays, part } = (value ?? {}) as Partial<RequestPreferences>
    const valid = Array.isArray(weekdays) && weekdays.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)
    if (!valid || !part || !PARTS.includes(part)) throw invalid('Cal dir quins dies i hores li van bé.')
    return { weekdays: [...new Set(weekdays)].sort((a, b) => a - b), part }
  }

  const readRequest = (body: unknown): NewPortalRequest => {
    const { visit_date, kind, reason, note, preferences, appointment_id = null, whatsapp = [] } =
      (body ?? {}) as Partial<NewPortalRequest>
    if (!Array.isArray(whatsapp) || !whatsapp.every((item) => TEAM_CONTACTS.includes(item))) {
      throw invalid('Cal dir a qui vol avisar.')
    }
    if (typeof visit_date !== 'string') throw invalid('Cal dir quina visita és.')
    if (!kind || !Object.hasOwn(KIND_TITLE, kind)) throw invalid('Cal dir què necessita.')
    if (!reason || !Object.hasOwn(REASON_TEXT, reason)) throw invalid('Cal dir el motiu.')
    if (typeof note !== 'string' || note.length > NOTE_MAX) throw invalid(`La nota pot tenir fins a ${NOTE_MAX} lletres.`)
    return {
      visit_date, kind, reason, note: note.trim(), preferences: kind === 'cancel' ? null : readPreferences(preferences),
      appointment_id, whatsapp: TEAM_CONTACTS.filter((item) => whatsapp.includes(item)),
    }
  }

  /** Les cites es mantenen i `agenda_version` no puja: encara no ha canviat res. */
  const createRequest = (body: NewPortalRequest): PortalRequest => {
    const who = require('manage_appointments')
    const asked = readRequest(body)
    const visit = visitOf(who, asked.visit_date)
    if (visit.request && isOpen(visit.request)) {
      throw new MockApiError(409, 'already_decided', 'Ja ha demanat un canvi per a aquesta visita.')
    }
    if (!visit.can_request) throw invalid('Aquesta visita ja no es pot canviar.')
    const day = dayAppointments(who, asked.visit_date)
    const asksFor = asked.appointment_id ? day.filter((item) => item.id === asked.appointment_id) : day
    if (asksFor.length === 0) throw invalid('Aquesta prova ja no és en aquesta visita.')
    state.sequence += 1
    const request: PortalRequest = {
      ...asked, id: `REQ-${state.sequence}`, created_at: now, created_by: who.label,
      appointment_name: asked.appointment_id ? guideOf(who, asksFor[0]!).name : null, status: 'sent', new_date: null, answer: null,
    }
    const incident = context.openRequest(who.participant_id, request, asksFor)
    record({
      action: 'change_requested', title: incident.title, detail: incident.detail, validation: 'pending', incident_id: incident.id,
    })
    recordAccess('request_sent', `Visita de ${formatDayLong(asked.visit_date)}`)
    return structuredClone(request)
  }

  // ---------- Avisos ----------

  const notify = (participantId: string, notice: Pick<StoredNotice, 'kind' | 'visit_date'> & Partial<StoredNotice>) => {
    state.sequence += 1
    state.notices.unshift({
      id: `AV-${state.sequence}`, at: now, participant_id: participantId, previous_date: null, detail: null, ...notice,
    })
  }

  /** Un avís per dia que canvia, encara que coordinació mogui les proves d'una en una. */
  const notifyMoved = (from: ISODateTime, moved: Appointment) => {
    const { participant_id } = moved
    const [previous_date, visit_date] = [dayOf(from), dayOf(moved.start)]
    const isSame = (item: StoredNotice) =>
      item.kind === 'moved' && item.participant_id === participant_id &&
      item.visit_date === visit_date && item.previous_date === previous_date
    const names = state.notices.find(isSame)?.moved_tests ?? []
    state.notices = state.notices.filter((item) => !isSame(item))
    notify(participant_id, {
      kind: 'moved', visit_date, previous_date, moved_tests: [...new Set([...names, testName(moved)])],
    })
  }

  /** Coordinació anul·la una sola prova. Si aquell dia en queden d'altres, hi ha d'anar igualment. */
  const notifyCancelled = (item: Appointment, stays: boolean) =>
    notify(item.participant_id, {
      kind: 'cancelled', visit_date: dayOf(item.start), detail: stays ? testName(item) : null,
    })

  /** Un per visita: la vigília, o de 2 a 7 dies abans. */
  const reminders = (who: Account): Omit<StoredNotice, 'participant_id'>[] =>
    [...new Set(appointmentsOf(who).map((item) => dayOf(item.start)))].flatMap((date) => {
      const days = daysBetween(now, date)
      if (days < 1 || days > 7 || stateOf(dayAppointments(who, date)) === 'cancelled') return []
      const before = days === 1 ? 1 : 7
      return [{
        id: `REM-${date}-${before}`, at: `${addDays(date, -before)}T09:00`, kind: 'reminder' as const,
        visit_date: date, previous_date: null, detail: arrivalText(who, date),
      }]
    })

  const arrivalText = (who: Account, date: ISODate) => `Ha d’arribar a les ${formatTime(summaryOf(who, date).arrival)}.`

  const notices = (): PortalNotice[] => {
    const who = account()
    const read = state.read.get(who.id)
    const liveOn = (date: ISODate) => dayAppointments(who, date).filter((item) => item.status !== 'cancelled').length
    const team = state.notices
      .filter((item) => item.participant_id === who.participant_id)
      .filter((item) => who.kind === 'participant' || !PRIVATE_NOTICES.includes(item.kind))
      // Si la visita s'ha tornat a moure, la data de l'avís antic ja no val.
      .filter((item) => item.kind !== 'moved' || liveOn(item.visit_date!) > 0)
      .map(({ id, at, kind, visit_date, previous_date, detail, moved_tests }) => ({
        id, at, kind, visit_date, previous_date,
        detail: kind === 'moved' ? arrivalText(who, visit_date!) : detail,
        // Si el dia d'abans encara hi ha altres proves, només ha canviat una part de la visita.
        tests: moved_tests && liveOn(previous_date!) > (previous_date === visit_date ? moved_tests.length : 0)
          ? formatList(moved_tests) : null,
      }))
    return [
      ...(who.permissions.includes('view_agenda') ? team : []),
      ...(who.permissions.includes('receive_reminders') ? reminders(who) : []),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((item) => ({
        ...item,
        read: read?.has(item.id) ?? false,
        sms: item.kind === 'reminder' && stateOf(dayAppointments(who, item.visit_date!)) === 'to_confirm',
      }))
  }

  const readNotice = (id: string): PortalNotice => {
    const { id: accountId } = account()
    if (!notices().some((item) => item.id === id)) throw notFound('Aquest avís ja no existeix.')
    state.read.set(accountId, new Set(state.read.get(accountId)).add(id))
    return notices().find((item) => item.id === id)!
  }

  // ---------- Diari i consultes ----------

  /** El diari i les consultes no es poden compartir: cap permís els obre a un familiar. */
  const participantOnly = (): Account => {
    const found = account()
    if (found.kind === 'participant') return found
    throw new MockApiError(403, 'forbidden', 'Només ho pot veure el participant.')
  }

  const readText = (value: unknown, { required }: { required: boolean }): string => {
    const text = typeof value === 'string' ? value.trim() : ''
    if (required && text === '') throw invalid('Cal escriure alguna cosa.')
    if (text.length > TEXT_MAX) throw invalid(`El text pot tenir fins a ${TEXT_MAX} lletres.`)
    return text
  }

  const newMessageId = () => {
    state.sequence += 1
    return `MIS-${state.sequence}`
  }

  const readOption = <T extends string>(options: readonly T[], value: unknown, message: string): T => {
    if (!options.includes(value as T)) throw invalid(message)
    return value as T
  }

  const readName = (value: unknown, message: string): string => {
    const name = typeof value === 'string' ? value.trim() : ''
    if (name === '' || name.length > NAME_MAX) throw invalid(message)
    return name
  }

  /** Una data que ja ha passat, o avui. */
  const readPastDate = (value: unknown): ISODate => {
    const valid = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
    if (!valid || value > dayOf(now)) throw invalid('La data no pot ser posterior a avui.')
    return value
  }

  const messagesOf = (participantId: string) => state.messages.filter((item) => item.participant_id === participantId)

  const diary = (): DiaryEntry[] =>
    structuredClone(
      messagesOf(participantOnly().participant_id).flatMap((item) => (item.kind === 'diary' ? [item.entry] : [])),
    )

  /** Al registre no hi va ni el text ni el tema: són dades de salut. */
  const addDiaryEntry = (body: NewDiaryEntry): DiaryEntry => {
    const { participant_id } = participantOnly()
    const { topics, severity, text, meva_salut } = (body ?? {}) as Partial<NewDiaryEntry>
    const valid = Array.isArray(topics) && topics.length > 0 && topics.every((topic) => TOPICS.includes(topic))
    if (!valid) throw invalid('Cal dir què ha canviat.')
    if (!severity || !SEVERITIES.includes(severity)) throw invalid('Cal dir quant l’afecta.')
    const entry: DiaryEntry = {
      at: now, topics: TOPICS.filter((topic) => topics.includes(topic)), severity,
      text: readText(text, { required: topics.includes('other') }), meva_salut: meva_salut === true,
      reviewed: null, id: newMessageId(),
    }
    state.messages.unshift({ participant_id, kind: 'diary', entry })
    record({ action: 'diary_added', title: 'Anotació nova al diari', detail: 'L’equip l’ha de revisar', validation: 'pending' })
    return structuredClone(entry)
  }

  const questions = (): Question[] =>
    structuredClone(
      messagesOf(participantOnly().participant_id).flatMap((item) => (item.kind === 'question' ? [item.question] : [])),
    )

  const ask = (body: NewQuestion): Question => {
    const { participant_id } = participantOnly()
    const { text: written, topic: asked = 'other' } = (body ?? {}) as Partial<NewQuestion>
    const text = readText(written, { required: true })
    const topic = readOption(QUESTION_TOPICS, asked, 'Cal dir sobre què és la consulta.')
    const question: Question = { id: newMessageId(), at: now, topic, text, answer: null }
    state.messages.unshift({ participant_id, kind: 'question', question })
    record({ action: 'question_asked', title: 'Consulta nova a l’equip', detail: 'Espera resposta', validation: 'pending' })
    return structuredClone(question)
  }

  // ---------- Material, dispositius i estudi ----------

  const patientDocuments = (): PatientDocument[] =>
    structuredClone(
      messagesOf(participantOnly().participant_id).flatMap((item) => (item.kind === 'document' ? [item.document] : [])),
    )

  const addPatientDocument = (body: NewPatientDocument): PatientDocument => {
    const { participant_id } = participantOnly()
    const { type, center, test_date, note, file_name } = (body ?? {}) as Partial<NewPatientDocument>
    const document: PatientDocument = {
      at: now,
      type: readOption(DOCUMENT_TYPES, type, 'Cal dir què és el document.'),
      center: readName(center, 'Cal dir de quin centre és.'),
      test_date: readPastDate(test_date),
      note: readText(note, { required: false }),
      file_name: readName(String(file_name ?? '').slice(-NAME_MAX), 'Cal triar un fitxer.'),
      security_checked: true, reviewed: null, id: newMessageId(),
    }
    state.messages.unshift({ participant_id, kind: 'document', document })
    record({ action: 'document_added', title: 'Document nou del participant', detail: 'L’equip l’ha de revisar', validation: 'pending' })
    return structuredClone(document)
  }

  const devices = (): Device[] =>
    structuredClone(
      messagesOf(participantOnly().participant_id).flatMap((item) => (item.kind === 'device' ? [item.device] : [])),
    )

  const addDevice = (body: NewDevice): Device => {
    const { participant_id } = participantOnly()
    const { type, model, origin, since } = (body ?? {}) as Partial<NewDevice>
    const device: Device = {
      at: now,
      type: readOption(DEVICE_TYPES, type, 'Cal dir quin aparell és.'),
      model: readName(model, 'Cal dir la marca o el model.'),
      origin: readOption(DEVICE_ORIGINS, origin, 'Cal dir qui l’ha proposat.'),
      since: readPastDate(since),
      reviewed: null, id: newMessageId(),
    }
    state.messages.unshift({ participant_id, kind: 'device', device })
    record({ action: 'device_added', title: 'Dispositiu nou del participant', detail: 'L’equip l’ha d’acceptar', validation: 'pending' })
    return structuredClone(device)
  }

  const removeDevice = (id: string): Device[] => {
    const { participant_id } = participantOnly()
    const found = messagesOf(participant_id).find((item) => item.kind === 'device' && item.device.id === id)
    if (!found) throw notFound('Aquest dispositiu ja no hi és.')
    state.messages = state.messages.filter((item) => item !== found)
    record({ action: 'device_removed', title: 'Dispositiu tret pel participant', detail: 'Ja no el fa servir' })
    return devices()
  }

  const medication = (): Medication[] => {
    participantOnly()
    return structuredClone(portalJson.medication)
  }

  /** El que està en curs surt de la seva agenda. Els anteriors són d'exemple. */
  const trials = (): Trial[] => {
    const who = participantOnly()
    const study = studyOf(who)
    const tests = new Map<string, Trial['tests'][number]>()
    const live = appointmentsOf(who).filter((item) => item.status !== 'cancelled')
    for (const item of live) {
      const { name } = guideOf(who, item)
      const test = tests.get(name) ?? { name, place: `Hospital de Sant Pau, edifici ${buildingOf(item)}`, dates: [] }
      test.dates.push(dayOf(item.start))
      tests.set(name, test)
    }
    const current: Trial = {
      ...portalJson.trial,
      id: study.id, name: study.name, from: live[0] ? dayOf(live[0].start) : dayOf(now), to: null, example: false,
      places: [...new Set([...tests.values()].map((test) => test.place))].sort(),
      tests: [...tests.values()],
    }
    return structuredClone([current, ...portalJson.past_trials])
  }

  // ---------- Família ----------

  const family = (): Family => {
    const { participant_id } = participantOnly()
    const own = <T extends { participant_id: string }>(items: readonly T[]) =>
      items.filter((item) => item.participant_id === participant_id)
    return {
      relatives: own(state.accounts).flatMap(({ id, kind, label, relation, permissions, name = '', phone = '', emergency = false }): Relative[] =>
        kind === 'relative'
          ? [{
              id, label, relation: relation!, name, phone, emergency, code: id, permissions: [...permissions],
              last_login: state.access_log.find((entry) => entry.kind === 'login' && entry.actor_id === id)?.at ?? null,
            }]
          : [],
      ),
      history: own(state.access_log).map(({ at, actor, kind, detail }) => ({ at, actor, kind, detail })),
    }
  }

  /** Sempre en el mateix ordre. Qui gestiona les cites les ha de poder veure. */
  const readPermissions = (value: unknown): PortalPermission[] => {
    const valid = Array.isArray(value) && value.every((item) => ALL_PERMISSIONS.includes(item as PortalPermission))
    if (!valid) throw invalid('Cal dir què pot fer aquesta persona.')
    return ALL_PERMISSIONS.filter(
      (item) => value.includes(item) || (item === 'view_agenda' && value.includes('manage_appointments')),
    )
  }

  /** Amb el codi d'un altre participant, com si no existís. */
  const relativeOf = ({ participant_id }: Account, id: string): Account => {
    const found = state.accounts.find(
      (item) => item.id === id && item.kind === 'relative' && item.participant_id === participant_id,
    )
    if (!found) throw notFound('Aquesta persona ja no té accés.')
    return found
  }

  /** Nom i telèfon no són obligatoris a l'API. No surten mai al registre. */
  const readContact = (name: unknown, phone: unknown) => {
    const contact = { name: String(name ?? '').trim(), phone: String(phone ?? '').trim() }
    if (contact.name.length > NAME_MAX) throw invalid(`El nom pot tenir fins a ${NAME_MAX} lletres.`)
    if (contact.phone && !/^\+?[\d ]{9,16}$/.test(contact.phone)) throw invalid('El telèfon no és correcte. Repassi’l.')
    return contact
  }

  const setEmergency = (target: Account, emergency: boolean) => {
    for (const item of state.accounts) {
      if (item.participant_id === target.participant_id && emergency) item.emergency = false
    }
    target.emergency = emergency
  }

  const addRelative = (body: NewRelative): Family => {
    const { participant_id } = participantOnly()
    const { relation, permissions, name, phone, emergency } = (body ?? {}) as Partial<NewRelative>
    if (!relation || !Object.hasOwn(RELATION_TEXT, relation)) throw invalid('Cal dir qui és aquesta persona.')
    const allowed = readPermissions(permissions)
    const contact = readContact(name, phone)
    state.last_relative += 1
    const label = `${RELATION_TEXT[relation]} de ${participant_id}`
    const added: Account = {
      id: `FAM${String(state.last_relative).padStart(2, '0')}`, kind: 'relative', label, participant_id, relation,
      permissions: allowed, ...contact,
    }
    state.accounts.push(added)
    setEmergency(added, emergency === true)
    recordAccess('relative_added', describeAccess(label, allowed))
    record({ action: 'relative_added', title: 'Accés donat a un familiar', detail: describeAccess(label, allowed) })
    return family()
  }

  const setPermissions = (id: string, body: { permissions: PortalPermission[]; emergency?: boolean }): Family => {
    const found = relativeOf(participantOnly(), id)
    const before = describeAccess(found.label, found.permissions)
    found.permissions = readPermissions((body ?? {}).permissions)
    if (typeof body.emergency === 'boolean') setEmergency(found, body.emergency)
    const after = describeAccess(found.label, found.permissions)
    if (after !== before) {
      recordAccess('permissions_changed', after)
      record({ action: 'relative_permissions_changed', title: 'Permisos d’un familiar canviats', detail: after, before, after })
    }
    return family()
  }

  /** La sessió que tingui oberta deixa de valer: el compte es busca a cada petició. */
  const removeRelative = (id: string): Family => {
    const found = relativeOf(participantOnly(), id)
    state.accounts = state.accounts.filter((item) => item !== found)
    recordAccess('relative_removed', found.label)
    record({ action: 'relative_removed', title: 'Accés tret a un familiar', detail: found.label })
    return family()
  }

  // ---------- Contingut autoritzat ----------

  const authorizedOnly = <T extends { authorized: unknown }>(items: readonly T[]) =>
    structuredClone(items.filter((item) => item.authorized !== null))

  const faq = (): FaqEntry[] => {
    account()
    return authorizedOnly(portalJson.faq) as FaqEntry[]
  }

  const documents = (): PortalDocument[] => {
    account()
    return authorizedOnly(portalJson.documents) as PortalDocument[]
  }

  // ---------- Web professional ----------

  const toMessage = (item: StoredMessage): ParticipantMessage => {
    const { participant_id, ...message } = structuredClone(item)
    void participant_id
    return message
  }

  const findMessage = (participantId: string, id: string): StoredMessage => {
    const found = messagesOf(participantId).find((item) => contentOf(item).id === id)
    if (!found) throw notFound('Aquest missatge no existeix.')
    return found
  }

  /** Amb l'hora del portal: al mòbil no pot sortir una resposta amb data de més endavant. */
  const logAnswer = (participantId: string, entry: Pick<AuditEntry, 'action' | 'title' | 'detail'>) =>
    context.log({ at: now, affects: [participantId], ...entry })

  const team = {
    messages: (participantId: string): ParticipantMessage[] => {
      context.authorize('messages:view')
      if (!context.data().participants.some((item) => item.id === participantId)) {
        throw notFound(`No existeix el participant ${participantId}.`)
      }
      return messagesOf(participantId).map(toMessage)
    },

    review: (participantId: string, id: string): ParticipantMessage => {
      context.authorize('messages:answer')
      const found = findMessage(participantId, id)
      if (found.kind === 'question') throw notFound('Aquest missatge no existeix.')
      const content = contentOf(found)
      if (content.reviewed) {
        throw new MockApiError(409, 'already_decided', `${content.reviewed.by} ja ho ha revisat.`)
      }
      content.reviewed = { by: context.userName(), at: now }
      const { notice, title } = REVIEWED[found.kind]
      notify(participantId, { kind: notice, visit_date: null })
      logAnswer(participantId, { action: notice, title, detail: 'S’ha avisat el participant' })
      return toMessage(found)
    },

    reply: (participantId: string, id: string, body: { text: string }): ParticipantMessage => {
      context.authorize('messages:answer')
      const found = findMessage(participantId, id)
      if (found.kind !== 'question') throw notFound('Aquest missatge no existeix.')
      if (found.question.answer) {
        throw new MockApiError(409, 'already_decided', `${found.question.answer.by} ja ha contestat aquesta consulta.`)
      }
      const text = readText((body ?? {}).text, { required: true })
      found.question.answer = { by: context.userName(), at: now, text }
      notify(participantId, { kind: 'question_answered', visit_date: null })
      logAnswer(participantId, { action: 'question_answered', title: 'Consulta contestada', detail: 'S’ha avisat el participant' })
      return toMessage(found)
    },

    pending: (): PendingMessages[] => {
      context.authorize('messages:view')
      return context.data().participants
        .map(({ id }) => {
          const own = messagesOf(id)
          const entries = own.flatMap((item) => (item.kind === 'diary' && !item.entry.reviewed ? [item.entry] : []))
          return {
            participant_id: id,
            diary: entries.length,
            questions: own.filter((item) => item.kind === 'question' && !item.question.answer).length,
            shared: own.filter((item) => (item.kind === 'document' || item.kind === 'device') && !contentOf(item).reviewed).length,
            severe: entries.some((entry) => entry.severity === 'severe'),
          }
        })
        .filter((item) => item.diary + item.questions + item.shared > 0)
        .sort((a, b) => Number(b.severe) - Number(a.severe) || a.participant_id.localeCompare(b.participant_id))
    },
  }

  const reset = () => {
    state = initialState()
  }

  return {
    login, logout, session, smsCode,
    visits, visit, confirm, unconfirm,
    requests, createRequest,
    notices, readNotice, notify, notifyMoved, notifyCancelled,
    diary, addDiaryEntry, questions, ask, faq, documents,
    patientDocuments, addPatientDocument, medication, devices, addDevice, removeDevice, trials,
    family, addRelative, setPermissions, removeRelative,
    team, reset,
  }
}

export type PortalApi = ReturnType<typeof createPortalApi>
