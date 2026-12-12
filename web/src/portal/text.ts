import type {
  AccessEvent, DiaryEntry, DiaryTopic, FaqEntry, PortalNotice, PortalPermission, PortalVisitState, Relation, RequestPreferences, Severity,
} from '@/api/portal-contract'
import { formatDayLong, formatDayMonth, formatMonth, weekdayName } from '@/lib/dates'
import { formatList, upperFirst } from '@/lib/text'

/**
 * Textos del portal: de vostè, frases curtes, sense sigles ni codis.
 * El que s'explica de cada prova ve de l'API, perquè és de l'estudi.
 */
const APP = 'La Meva Ruta'

/** "el 15 de gener", "l’1 de febrer" */
const onDay = (date: string) => {
  const day = formatDayMonth(date)
  return /^(1|11) /.test(day) ? `l’${day}` : `el ${day}`
}

export const text = {
  app: APP,
  unit: 'Unitat de Memòria',
  skip: 'Ves al contingut',
  urgent: 'Si és urgent, truqui al 112.',
  watching: (participant: string) => `Està veient l’agenda de ${participant}`,

  login: {
    title: 'Entrar',
    intro: 'Aquí trobarà les seves visites a la Unitat de Memòria.',
    code: 'Codi',
    codeHelp: 'És al paper que li va donar l’equip.',
    password: 'Contrasenya',
    submit: 'Entrar',
    quick: 'Entrades de demostració',
    synthetic: 'Demostració amb dades sintètiques. No hi ha cap persona real.',
    other: 'Un altre participant',
  },

  nav: { label: 'Menú', home: 'Inici', visits: 'Visites', diary: 'Diari', help: 'Ajuda' },

  account: { label: (name: string) => `El seu compte, ${name}`, leave: 'Sortir' },

  call: {
    button: 'Trucar',
    title: 'Unitat de Memòria',
    hours: 'De dilluns a divendres, de 8 a 15 h',
    phone: '93 000 00 00',
    example: 'Telèfon d’exemple: la demo no truca.',
    close: 'Tancar',
  },

  state: {
    to_confirm: 'Per confirmar',
    confirmed: 'Confirmada',
    under_review: 'En revisió',
    change_requested: 'Canvi demanat',
    in_progress: 'En curs',
    done: 'Feta',
    cancelled: 'Anul·lada',
  } satisfies Record<PortalVisitState, string>,
  stateDetail: {
    under_review: 'L’equip està revisant l’hora d’aquesta cita. L’avisarem.',
    cancelled: 'Aquesta visita està anul·lada. No ha de venir.',
  } as Partial<Record<PortalVisitState, string>>,

  home: {
    title: 'Inici',
    next: 'La seva propera visita',
    nextOf: (participant: string) => `La propera visita de ${participant}`,
    steps: (n: number) => `${n} proves`,
    open: 'Veure què he de fer',
    openRelative: 'Veure com es prepara',
    empty: 'Encara no té cap visita programada. L’avisarem.',
    emptyRelative: 'Encara no hi ha cap visita programada.',
    noAgenda: (participant: string) => `${participant} encara no li ha donat permís per veure l’agenda.`,
  },

  visits: {
    title: 'Visites',
    stage: (position: number, total: number) => `Visita ${position} de ${total} de l’estudi`,
    past: 'Visites fetes',
    month: (date: string) => `${upperFirst(formatMonth(date))} de ${date.slice(0, 4)}`,
  },

  visit: {
    title: 'La visita',
    back: 'Totes les visites',
    day: (n: number, total: number) => `Dia ${n} ${total === 1 ? 'd’' : 'de '}${total}`,
    arrive: (time: string) => `Arribi a les ${time}`,
    ends: (time: string) => `Acabarà cap a les ${time}`,
    building: (buildings: readonly string[]) =>
      buildings.length > 1 ? `Edificis ${buildings.join(' i ')}` : `Edifici ${buildings[0]}`,
    steps: 'Què farem',
    what: 'Què és',
    before: 'Abans de venir',
    bring: 'Què ha de portar',
    companion: 'Acompanyant',
    after: 'Després',
    map: 'Com arribar-hi',
    mapDetail: (buildings: readonly string[]) =>
      buildings.length > 1
        ? `Comença a l’edifici ${buildings[0]} i després va a l’edifici ${buildings[1]}.`
        : `Ha d’anar a l’edifici ${buildings[0]}.`,
    mapExample: 'Plànol d’exemple',
    entrance: 'Entrada',
    print: 'Imprimir',
    calendar: 'Afegir al calendari',
    example: 'Textos d’exemple. Els ha de validar l’equip clínic.',
  },

  confirm: {
    button: 'Confirmo que vindré',
    buttonRelative: 'Confirmar la visita',
    done: 'Ha confirmat que vindrà. L’esperem.',
    doneBy: (who: string) => `${who} ha confirmat la visita. L’esperem.`,
    undo: 'Desfer la confirmació',
    sending: 'S’està enviant…',
  },

  request: {
    title: 'No puc venir',
    titleRelative: 'No pot venir',
    back: 'Tornar sense demanar res',
    kept: 'La cita es manté fins que l’equip li respongui.',
    position: (n: number, total: number) => `Pas ${n} de ${total}`,
    steps: {
      kind: 'Què necessita?', reason: 'Per què?', when: 'Quins dies li van bé?', summary: 'Revisi-ho i enviï-ho',
    },
    kind: { change_day: 'Canviar el dia', change_time: 'Canviar l’hora', cancel: 'Anul·lar la visita' },
    reason: {
      ill: 'No em trobo bé', other_appointment: 'Tinc una altra cita', companion: 'L’acompanyant no pot venir', other: 'Un altre motiu',
    },
    note: 'Vol afegir alguna cosa? No és obligatori.',
    anyDay: 'Pot triar més d’un dia. Si no en tria cap, entendrem que li va bé qualsevol.',
    partTitle: 'A quina hora li va bé?',
    whenTime: 'A quina hora li va bé?',
    whenSummary: 'Quan li va bé',
    part: { early: 'Abans de les 11.00', late: 'Després de les 11.00', any: 'Qualsevol hora' },
    preferences: ({ weekdays, part }: RequestPreferences) => {
      const days = weekdays.length > 0 ? formatList(weekdays.map(weekdayName)) : 'Qualsevol dia'
      const hours = { early: 'abans de les 11.00', late: 'després de les 11.00', any: 'a qualsevol hora' }[part]
      return `${upperFirst(days)}, ${hours}`
    },
    missing: 'Triï una opció per continuar.',
    next: 'Continuar',
    previous: 'Enrere',
    send: 'Enviar la petició',
    changed: 'Aquesta visita ha canviat mentre omplia la petició.',
    notAllowed: 'Aquesta visita no es pot canviar des d’aquí. Si no pot venir, truqui a la Unitat.',
    seeVisits: 'Veure les visites',
    backToVisit: 'Tornar a la visita',
    status: {
      sent: 'Petició enviada',
      in_review: 'L’equip ho està mirant',
      rejected: 'No s’ha pogut canviar la visita. La cita es manté.',
    },
    answer: (reason: string) => `L’equip li diu: ${reason}`,
  },

  notices: {
    title: 'Avisos',
    reminders: 'Recordatoris',
    see: 'Veure la visita',
    seeAnswer: 'Veure la resposta',
    ok: 'D’acord',
    okFor: (day: string) => `D’acord, recordatori de ${day}`,
    of: ({ kind, visit_date, previous_date, detail }: PortalNotice): { title: string; detail: string | null } => {
      const day = visit_date ? formatDayLong(visit_date) : ''
      switch (kind) {
        case 'moved':
          return visit_date === previous_date
            ? { title: `Nova hora: ${day}`, detail }
            : { title: `Nova data: ${day}`, detail: `Abans era ${formatDayLong(previous_date!)}. ${detail}` }
        case 'cancelled':
          return { title: `Visita anul·lada: ${day}`, detail: 'Aquest dia no ha de venir.' }
        case 'request_rejected':
          return { title: 'No s’ha pogut canviar la visita', detail: `La cita de ${day} es manté. L’equip li diu: ${detail}` }
        case 'question_answered':
          return { title: 'L’equip ha respost la seva consulta', detail }
        case 'diary_reviewed':
          return { title: 'L’equip ha llegit la seva anotació', detail }
        case 'reminder':
          return { title: `Recordatori: ${day}`, detail }
      }
    },
    smsExample: 'Simulació: no s’envia cap SMS',
    sms: ({ visit_date, detail }: PortalNotice) =>
      `Hospital de Sant Pau: té una visita el ${formatDayLong(visit_date!)}. ${detail} Confirmi-la a ${APP} o truqui’ns.`,
  },

  diary: {
    title: 'Diari',
    intro: 'Anoti aquí els canvis que noti. Ho llegirà l’equip.',
    topics: 'Què ha canviat?',
    topic: {
      sleep: 'El son', memory: 'La memòria', mood: 'L’estat d’ànim', fall: 'Una caiguda', headache: 'Mal de cap',
      dizziness: 'Mareig', new_medication: 'Un medicament nou', emergency: 'He anat a urgències', other: 'Altres',
    } satisfies Record<DiaryTopic, string>,
    severity: 'Quant l’afecta?',
    level: { mild: 'Lleu', moderate: 'Moderat', severe: 'Greu' } satisfies Record<Severity, string>,
    text: 'Expliqui-ho amb les seves paraules.',
    optional: 'No és obligatori.',
    send: 'Enviar a l’equip',
    missing: 'Triï què ha canviat i quant l’afecta.',
    missingText: 'Expliqui què ha canviat.',
    sent: 'Ho hem enviat. L’equip ho llegirà.',
    sentSevere: 'Ho hem enviat. Truqui ara a la Unitat.',
    another: 'Anotar una altra cosa',
    list: 'El que ha anotat',
    empty: 'Encara no ha anotat res.',
    reviewed: ({ reviewed }: DiaryEntry) =>
      reviewed ? `Revisat per l’equip, ${formatDayLong(reviewed.at)}` : 'Enviat',
  },

  help: {
    title: 'Ajuda',
    search: 'Què vol saber?',
    submit: 'Buscar',
    result: 'Resultat',
    clinical: 'Això li ha de respondre l’equip.',
    clinicalRelative: 'Truqui a la Unitat i en parlem.',
    none: 'No tenim cap resposta preparada per a això.',
    notFound: 'No és el que buscava? Pregunti-ho a l’equip.',
    question: 'La seva consulta',
    send: 'Enviar-ho a l’equip',
    missing: 'Escrigui la seva consulta.',
    sent: 'Ho hem enviat. La resposta sortirà aquí.',
    mine: 'Les meves consultes',
    waiting: 'Enviat. Encara no hi ha resposta.',
    answeredBy: (by: string, at: string) => `${by}, ${formatDayLong(at)}`,
    faq: 'Preguntes freqüents',
    documents: 'Material de l’estudi',
    authorized: ({ by, at }: FaqEntry['authorized']) => `Autoritzat per ${by} ${onDay(at)}.`,
    version: (version: string) => `Versió ${version}.`,
  },

  family: {
    title: 'Família',
    intro: 'Pot donar accés a un familiar o a qui l’acompanya. Vostè decideix què pot fer. Mai no veurà el seu diari ni les seves consultes.',
    empty: 'Encara no ha donat accés a ningú.',
    code: 'Codi per entrar:',
    lastLogin: (day: string) => `Última entrada: ${day}.`,
    neverLogin: 'Encara no ha entrat mai.',
    can: 'Què pot fer?',
    permission: {
      view_agenda: 'Veure l’agenda', receive_reminders: 'Rebre recordatoris',
      manage_appointments: 'Confirmar les cites i demanar canvis',
    } satisfies Record<PortalPermission, string>,
    saved: 'Canvi desat.',
    remove: 'Treure l’accés',
    removeTitle: (who: string) => `Vol treure l’accés a ${who}?`,
    removeDetail: 'Deixarà de veure l’agenda ara mateix. El codi ja no servirà.',
    removeYes: 'Sí, treure l’accés',
    removeNo: 'No, deixar-ho com està',
    add: 'Afegir una persona',
    who: 'Qui és aquesta persona?',
    noName: 'No cal dir-ne el nom.',
    relation: {
      daughter: 'Filla', son: 'Fill', partner: 'Parella', sibling: 'Germà o germana', carer: 'Persona cuidadora',
      other: 'Un altre familiar o una amistat',
    } satisfies Record<Relation, string>,
    missing: 'Triï qui és aquesta persona.',
    give: 'Donar accés',
    cancel: 'Tornar sense afegir ningú',
    added: (who: string, code: string) =>
      `Fet. El codi per entrar de ${who} és ${code}. A la demostració, la contrasenya és la mateixa que la seva.`,
    history: 'Historial',
    event: ({ actor, kind, detail }: AccessEvent): string => {
      switch (kind) {
        case 'login':
          return `${actor} ha entrat`
        case 'relative_added':
          return `${actor} ha donat accés a ${detail}`
        case 'relative_removed':
          return `${actor} ha tret l’accés a ${detail}`
        case 'permissions_changed':
          return `${actor} ha canviat què pot fer ${detail}`
        case 'visit_confirmed':
          return `${actor} ha confirmat la cita. ${detail}`
        case 'request_sent':
          return `${actor} ha demanat un canvi. ${detail}`
      }
    },
  },

  calendar: {
    title: 'Visita a la Unitat de Memòria',
    place: (building: string) => `${building}, Unitat de Memòria, Hospital de Sant Pau`,
  },

  status: {
    loading: 'Carregant…',
    errorTitle: 'No s’han pogut carregar les dades',
    retry: 'Tornar-ho a provar',
    network: 'No hi ha connexió. Comprovi la wifi o les dades del mòbil.',
    unexpected: 'Alguna cosa ha fallat. Torni-ho a provar.',
    notSent: 'No s’ha pogut enviar. Comprovi la connexió i torni-ho a provar.',
    notFound: 'Aquesta pàgina no existeix',
    crash: 'Alguna cosa ha fallat',
    goHome: 'Anar a Inici',
  },
}

/** "Demà, dimarts 2 de febrer" */
export function dateFrom(today: string, tomorrow: string, date: string): string {
  const day = formatDayLong(date)
  if (date === today) return `Avui, ${day}`
  return date === tomorrow ? `Demà, ${day}` : upperFirst(day)
}
