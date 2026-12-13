import type {
  AccessEvent, DeviceOrigin, DeviceType, DiaryEntry, DiaryTopic, DocumentType, FaqEntry, PortalNotice, PortalPermission,
  PortalVisitState, QuestionTopic, Relation, RequestPreferences, Review, Severity, StudyStage, TeamContact,
} from '@/api/portal-contract'
import { formatDayLong, formatDayMonth, formatMonth, formatOfDay, weekdayName } from '@/lib/dates'
import { formatList, lowerFirst, upperFirst } from '@/lib/text'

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

/** "10 de març de 2025" */
export const dateWithYear = (date: string) => `${formatDayMonth(date)} de ${date.slice(0, 4)}`

const reviewed = (review: Review | null, done: string) =>
  review ? `${done}, ${formatDayLong(review.at)}` : 'Pendent de revisió'

export const text = {
  app: APP,
  unit: 'Unitat de Memòria',
  skip: 'Ves al contingut',
  colors: 'Colors',
  urgent: 'Si és urgent, truqui al 112.',
  watching: (participant: string) => `Està veient l’agenda de ${participant}`,

  login: {
    title: 'Entrar',
    intro: 'Aquí trobarà les seves visites a la Unitat de Memòria.',
    code: 'Codi',
    codeHelp: 'És al paper que li va donar l’equip.',
    password: 'Contrasenya',
    submit: 'Entrar',
    sms: 'Entrar amb un codi per SMS',
    smsAsk: 'Enviar-me el codi',
    smsExample: 'Simulació: no s’envia cap SMS.',
    smsMessage: (code: string) => `Hospital de Sant Pau: el seu codi per entrar és ${code}.`,
    smsCode: 'Codi de l’SMS',
    smsBack: 'Entrar amb contrasenya',
    quick: 'Entrades de demostració',
    synthetic: 'Demostració amb dades sintètiques. No hi ha cap persona real.',
    other: 'Un altre participant',
  },

  nav: { label: 'Menú', home: 'Inici', visits: 'Visites', diary: 'Diari', chat: 'Xat', help: 'Ajuda' },

  account: { label: (name: string) => `El seu compte, ${name}`, leave: 'Sortir' },

  call: {
    button: 'Trucar',
    title: 'A qui vol trucar?',
    contacts: [
      { name: 'Trucar al CAP', detail: 'CAP Guinardó (exemple)', phone: '93 348 99 01', tone: 'cap' },
      {
        name: 'Trucar a l’hospital', detail: 'Unitat de Memòria · Sant Pau (exemple). De dilluns a divendres, de 8 a 15 h',
        phone: '93 556 57 75', tone: 'hospital',
      },
    ] as const,
    emergency: 'El seu contacte d’emergència',
    example: 'Toqui un requadre per trucar.',
    connecting: (name: string, phone: string) => `Connectant per trucar: ${name} · ${phone}…`,
    cancel: 'Cancel·lar',
    close: 'Entesos',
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
    actions: 'Què vol fer?',
    loggedIn: (time: string) => `Ha entrat avui a les ${time}. Si no ha estat vostè, truqui a la Unitat.`,
    noAgenda: (participant: string) => `${participant} encara no li ha donat permís per veure l’agenda.`,
    eyebrow: 'Les meves visites',
    menu: 'Què vol fer?',
    backToMenu: 'Menú',
    tiles: {
      home: 'Inici',
      diaryChat: 'Diari i xat',
      family: 'Familiars i autoritzacions',
      devices: 'Dispositius',
      material: 'Material adjunt',
      call: 'Trucar',
      calendar: 'Calendari',
      help: 'Ajuda',
    },
    cancelled: 'Visita cancel·lada',
    cancelledWhen: (time: string, building: string) => `A les ${time} · ${building}`,
    cancelledWhich: (name: string, n: number, total: number) => `Visita ${name} · dia ${n} de ${total}`,
    cancelledByYou: 'Ha cancel·lat aquesta visita. L’hospital ja ho sap i el trucarà per donar-li una data nova.',
    cancelledByTeam: 'L’equip ha anul·lat aquesta visita. No ha de venir. L’hospital el trucarà per donar-li una data nova.',
    cancelledOpen: 'Veure l’agenda d’aquest dia',
    upcoming: 'Properes visites',
    past: 'Visites anteriors',
    calendar: 'Calendari de visites',
    study: 'Veure el meu estudi',
    callCap: 'Trucar al CAP',
    callCapDetail: 'CAP Guinardó (exemple)',
    callUnit: 'Trucar a l’hospital',
    callUnitDetail: 'Unitat de Memòria · Sant Pau (exemple)',
    logout: 'Tancar sessió',
    studyCard: 'Estudi',
    studyCardDetail: 'Buscar les dades de l’estudi: assajos, proves i medicació',
    smsTitle: 'SMS enviat al ··· ·· 02 01 · Sant Pau',
    smsBody: (time: string) =>
      `Ha entrat a La Meva Ruta avui a les ${time}. Si no ha estat vostè, truqui a la Unitat de Memòria.`,
    smsExample: 'Simulació: no s’envia cap SMS real.',
    smsClose: 'Tancar l’avís de l’SMS',
    smsReminderBefore: 'Si no ho confirma en 24 hores, li enviarem un SMS per recordar-li, amb un ',
    smsReminderLink: 'enllaç de confirmació',
    smsReminderFrom: 'SMS · Sant Pau',
    smsReminderText: (day: string, time: string) => `Recordi confirmar la seva visita del ${day} a les ${time}. Confirmi aquí:`,
    nextLabel: 'Propera visita',
    nextOfLabel: (participant: string) => `Propera visita de ${participant}`,
    visitWhen: (time: string, building: string) => `A les ${time} · ${building}`,
    calendarHint: 'Toqui un dia de color per veure l’agenda d’aquella visita.',
    timeline: 'On soc de l’estudi',
    timelineOf: (participant: string) => `On és ${participant} de l’estudi`,
    resetDemo: 'Reiniciar demo (treure confirmacions i cancel·lacions)',
    resetting: 'S’està reiniciant…',
    agenda: 'Veure l’agenda d’aquest dia',
    cannotCome: 'No puc venir: cancel·lar la visita',
  },

  progress: {
    title: 'On soc de l’estudi',
    titleOf: (participant: string) => `On és ${participant} de l’estudi`,
    position: (position: number, total: number) => `Visita ${position} de ${total}`,
    finished: 'Ha fet totes les visites de l’estudi',
    /** "Basal" no s'entén: és la visita inicial del tractament. */
    name: (name: string) => (name === 'Basal' ? 'Inicial (basal)' : name),
    state: { done: 'Feta', now: 'Ara', next: 'Després' } satisfies Record<StudyStage['state'], string>,
    noDate: 'Encara sense data',
    all: 'Veure totes les visites de l’estudi',
    less: 'Veure’n menys',
  },

  visits: {
    crumb: 'Inici › Properes visites',
    title: 'Visites',
    stage: (position: number, total: number) => `Visita ${position} de ${total} de l’estudi`,
    view: 'Com les vol veure?',
    list: 'Llista',
    calendar: 'Calendari',
    previousMonth: 'Mes anterior',
    nextMonth: 'Mes següent',
    touch: 'Toqui un dia marcat per veure la visita.',
    noneInMonth: 'Aquest mes no té cap visita.',
    dayLabel: (date: string, state: PortalVisitState) => `${formatDayLong(date)}, ${text.state[state]}`,
    past: 'Visites fetes',
    month: (date: string) => `${upperFirst(formatMonth(date))} de ${date.slice(0, 4)}`,
  },

  visit: {
    crumb: 'Inici › Agenda del dia',
    title: 'La visita',
    back: 'Totes les visites',
    day: (n: number, total: number) => `Dia ${n} ${total === 1 ? 'd’' : 'de '}${total}`,
    arrive: (time: string) => `Arribi a les ${time}`,
    ends: (time: string) => `Acabarà cap a les ${time}`,
    building: (buildings: readonly string[]) =>
      buildings.length > 1 ? `Edificis ${buildings.join(' i ')}` : `Edifici ${buildings[0]}`,
    steps: 'Què farem',
    what: 'Què és',
    fasting: 'Dejú',
    medication: 'Els seus medicaments',
    warn: 'Avisi’ns abans si…',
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
    address: 'Hospital de Sant Pau. Carrer de Sant Quintí, 89, 08041 Barcelona',
    metro: 'Metro: L5, parada Sant Pau | Dos de Maig. L4, parada Guinardó | Hospital de Sant Pau.',
    entry: 'Entri per l’entrada principal i segueixi els rètols de la Unitat de Memòria.',
    wheelchair: 'Si necessita una cadira de rodes, demani-la al taulell d’informació.',
    openMaps: 'Obrir a Google Maps',
    opensOutside: 's’obre fora de l’app',
    entrance: 'Entrada',
    print: 'Imprimir',
    calendar: 'Afegir al calendari',
    googleCalendar: 'Afegir a Google Calendar',
    example: 'Textos d’exemple. Els ha de validar l’equip clínic.',
    summary: 'Resum del dia',
    arrival: 'Hora d’arribada',
    place: 'Lloc',
    placeValue: (buildings: readonly string[]) =>
      `${buildings.length > 1 ? `Edificis ${buildings.join(' i ')}` : `Edifici ${buildings[0]}`}, Unitat de Memòria`,
    mapAccess: 'Mapa i accés',
    duration: 'Durada',
    durationValue: (minutes: number) => {
      const h = Math.floor(minutes / 60)
      const m = minutes % 60
      return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`
    },
    endTime: 'Hora estimada de finalització',
    tests: 'Proves del dia',
    stepMeta: (minutes: number, building: string) => `${minutes} min · Edifici ${building}`,
    preparation: 'Preparació i acompanyant',
    itinerary: 'Itinerari i tot el que cal saber',
    cancel: 'Cancel·lar aquesta visita',
    change: 'Necessito canviar una cita',
    close: 'Tancar',
  },

  itinerary: {
    title: (visit: string) => `Itinerari · ${visit}`,
    back: 'Tornar',
    print: 'Imprimir o desar en PDF',
    participant: 'Participant',
    unit: (study: string) => `Unitat de Memòria${study ? ` · Estudi ${study}` : ''}`,
    where: 'On:',
    address: 'Hospital de la Santa Creu i Sant Pau · C/ Sant Quintí, 89 · 08041 Barcelona. Unitat de Memòria. Metro L5 Sant Pau | Dos de Maig.',
    arrival: 'Arribada',
    arrivalValue: (time: string, buildings: string) => `${time} · ${buildings}`,
    durationLine: (duration: string, end: string) => `Durada ${duration} · acaba cap a les ${end}`,
    stepMeta: (minutes: number, building: string) => `${minutes} minuts · Edifici ${building}`,
    preparation: 'Preparació:',
    noPreparation: 'No cal cap preparació especial.',
    bring: 'Què ha de portar:',
    bringDefault: [
      'targeta sanitària', 'llista de medicació', 'alguna cosa per esmorzar després de l’extracció', 'informes mèdics recents',
      'alguna cosa per entretenir-se (llibre, revista)',
    ],
    questions: 'Dubtes o canvis:',
    questionsText:
      'truqui a la Unitat de Memòria de l’Hospital de Sant Pau (93 556 57 75). Si no pot venir, avisi’ns des de l’aplicació La Meva Ruta.',
    footer: 'Document generat per La Meva Ruta. Les dades d’aquest prototip són sintètiques. Textos de preparació orientatius.',
  },

  confirm: {
    button: 'Confirmo que vindré',
    buttonRelative: 'Confirmar la visita',
    done: 'Ha confirmat que vindrà. L’esperem.',
    doneBy: (who: string) => `${who} ha confirmat la visita. L’esperem.`,
    undo: 'Desfer la confirmació',
    checkbox: 'Confirmo que vindré a aquesta visita',
    checkboxDay: 'Confirmo que vindré aquest dia',
    checked: 'Visita confirmada. Gràcies!',
    sending: 'S’està enviant…',
  },

  cancel: {
    crumb: 'Inici › Cancel·lar una visita',
    title: 'Cancel·lar una visita',
    which: 'Quina visita vol cancel·lar?',
    day: 'Dia',
    test: 'Prova',
    allTests: 'Totes les proves d’aquest dia',
    dayOnly: (date: string) => formatDayLong(date),
    dayOption: (date: string, visit: string) => `${upperFirst(formatDayLong(date))} · ${visit}`,
    why: 'Per què no pot venir?',
    reasons: {
      ill: 'Estic malalt o malalta', other_appointment: 'Coincideix amb una altra prova o cita', companion: 'L’acompanyant no pot venir',
      other: 'Un altre motiu',
    },
    noteOptional: 'Expliqui-ho aquí (opcional)',
    note: 'Expliqui-ho aquí',
    notePlaceholder: 'Per exemple: tinc febre des d’ahir.',
    missing: 'Expliqui per què no pot venir.',
    how: 'En confirmar, l’avís arriba a l’instant a l’equip de l’hospital: Unitat de Memòria.',
    confirm: 'Cancel·lar i avisar l’hospital',
    confirmTest: 'Cancel·lar la prova i avisar l’hospital',
    doneTitle: 'Visita cancel·lada',
    doneTest: 'Prova cancel·lada',
    doneText: 'L’hospital ja ha rebut l’avís. L’equip el trucarà per buscar una data nova.',
    whatsapp: 'Si vol, també ho pot enviar per WhatsApp (el missatge ja està escrit):',
    whatsappButton: 'Avisar per WhatsApp',
    whatsappText: ({ participant, study, what, date, reason, note }: {
      participant: string; study: string; what: string; date: string; reason: string; note: string
    }) =>
      `Hola, sóc el/la participant ${participant}${study ? ` de l’estudi ${study}` : ''}. Vull anul·lar la cita: ${what} del ${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}. Motiu: ${reason}${note.trim() ? `: ${note.trim()}` : ''}. Gràcies.`,
    back: 'Tornar a les meves visites',
  },
  request: {
    crumb: 'Inici › No puc venir',
    title: 'No puc venir',
    titleRelative: 'No pot venir',
    back: 'Tornar sense demanar res',
    kept: 'La cita es manté fins que l’equip li respongui.',
    position: (n: number, total: number) => `Pas ${n} de ${total}`,
    steps: {
      kind: 'Què necessita?', what: 'Què vol canviar?', reason: 'Per què?', when: 'Quins dies li van bé?', summary: 'Revisi-ho i enviï-ho',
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
    wholeDay: 'Tot el dia',
    onlyTest: (time: string, name: string) => `Només una prova: ${name}, a les ${time}`,
    onlyThis: (name: string) => `Només la prova: ${name}`,
    whatsapp: 'Vol avisar també per WhatsApp? No és obligatori.',
    whatsappExample: 'Simulació: no s’envia cap WhatsApp.',
    contact: { unit: 'Unitat de Memòria', coordination: 'Coordinació de l’estudi' } satisfies Record<TeamContact, string>,
    whatsappSent: (contacts: readonly string[]) => `També per WhatsApp: ${formatList(contacts)} (simulació).`,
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
    of: ({ kind, visit_date, previous_date, detail, tests }: PortalNotice): { title: string; detail: string | null } => {
      const day = visit_date ? formatDayLong(visit_date) : ''
      switch (kind) {
        case 'moved':
          if (tests && visit_date !== previous_date) {
            return {
              title: `Nova data per a ${tests}: ${day}`,
              detail: `La resta de la visita ${formatOfDay(previous_date!)} es manté. ${detail}`,
            }
          }
          return visit_date === previous_date
            ? { title: `Nova hora: ${day}`, detail: tests ? `Canvia: ${tests}. La resta es manté. ${detail}` : detail }
            : { title: `Nova data: ${day}`, detail: `Abans era ${formatDayLong(previous_date!)}. ${detail}` }
        case 'cancelled':
          if (detail) {
            return { title: `Prova anul·lada: ${detail}`, detail: `Era ${day}. La resta de la visita es manté.` }
          }
          return { title: `Visita anul·lada: ${day}`, detail: 'Aquest dia no ha de venir.' }
        case 'request_rejected':
          return { title: 'No s’ha pogut canviar la visita', detail: `La cita de ${day} es manté. L’equip li diu: ${detail}` }
        case 'question_answered':
          return { title: 'L’equip ha respost la seva consulta', detail }
        case 'diary_reviewed':
          return { title: 'L’equip ha llegit la seva anotació', detail }
        case 'document_reviewed':
          return { title: 'L’equip ha revisat el seu document', detail: 'Ja està registrat.' }
        case 'device_accepted':
          return { title: 'L’equip ha acceptat el seu dispositiu', detail }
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
    section: 'Diari del dia a dia',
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
    send: 'Desar i enviar a l’equip',
    missing: 'Triï què ha canviat i quant l’afecta.',
    missingText: 'Expliqui què ha canviat.',
    sent: 'Ho hem enviat. L’equip ho llegirà.',
    sentSevere: 'Ho hem enviat. Truqui ara a la Unitat.',
    another: 'Anotar una altra cosa',
    list: 'El que ha anotat',
    empty: 'Encara no ha anotat res.',
    reviewed: (entry: DiaryEntry) => reviewed(entry.reviewed, 'Revisat per l’equip'),
    salut: 'Enviar-ho també a La Meva Salut',
    salutExample: 'Simulació: a la demo no s’hi envia res.',
    salutSent: 'Enviat també a La Meva Salut (simulació)',
  },

  dictate: {
    start: 'Parlar en lloc d’escriure',
    stop: 'Ja he acabat de parlar',
    listening: 'L’escolto. Parli a poc a poc.',
    check: 'Repassi el text abans d’enviar-lo.',
    failed: 'No l’he pogut sentir. Provi-ho una altra vegada o escrigui-ho.',
    keyboard: 'Si prefereix parlar, toqui el micròfon del teclat.',
  },

  chat: {
    title: 'Xat',
    both: 'Diari i xat',
    crumb: 'Inici › Diari i xat',
    teamTitle: 'Xat amb l’equip mèdic',
    faqTitle: 'Consultes freqüents de la malaltia',
    view: 'Amb qui vol parlar?',
    team: 'Equip mèdic',
    faq: 'Preguntes freqüents',
    intro: 'Escrigui el seu dubte. L’equip li respondrà aquí.',
    topic: 'Sobre què és?',
    topics: {
      visit: 'Dubte sobre una visita o una prova', medication: 'Dubte sobre la medicació', study: 'Dubte sobre l’estudi',
      illness: 'Dubte sobre la malaltia', other: 'Un altre dubte',
    } satisfies Record<QuestionTopic, string>,
    message: 'El seu missatge',
    send: 'Enviar a l’equip mèdic',
    missing: 'Triï sobre què és i escrigui el missatge.',
    sent: 'Ho hem enviat. La resposta sortirà aquí.',
    another: 'Escriure un altre missatge',
    mine: 'Els seus missatges',
    empty: 'Encara no ha enviat cap missatge.',
    you: 'Vostè',
    waiting: 'Pendent de resposta',
    answered: 'Respost per l’equip',
    hello: 'Hola! Soc l’assistent de preguntes freqüents. Triï una pregunta o escrigui-la.',
    illness: 'Sobre la malaltia i l’estudi',
    visits: 'Sobre les visites',
  },

  material: {
    title: 'Material adjunt',
    crumb: 'Inici › Material adjunt',
    medication: 'Recepta electrònica activa',
    medicationNote: 'Dades d’exemple. No canviï cap medicament sense parlar amb l’equip.',
    since: (date: string, by: string) => `Des del ${dateWithYear(date)}. Receptat per: ${by}.`,
    add: 'Adjuntar un document',
    formTitle: 'Enviar un document a l’equip',
    what: 'Què és?',
    pick: 'Triï el tipus de document',
    addIntro: 'Pot enviar-nos informes, receptes o proves fetes en altres centres.',
    steps: { type: 'Quin document és?', origin: 'D’on és?', file: 'Triï el fitxer', summary: 'Revisi-ho i enviï-ho' },
    type: {
      report: 'Informe mèdic', prescription: 'Recepta electrònica', blood_test: 'Analítica', imaging: 'Prova d’imatge (ressonància, TAC…)',
      medication_list: 'Llista de medicació', specialist: 'Informe d’un altre especialista', other: 'Un altre document',
    } satisfies Record<DocumentType, string>,
    center: 'Centre mèdic',
    centerExample: 'Per exemple: CAP Guinardó',
    date: 'Dia que es va fer la prova',
    file: 'Fitxer (PDF o foto)',
    otherFile: 'Triar-ne un altre',
    chosen: 'Fitxer triat:',
    fileExample: 'Demostració: el fitxer no surt d’aquest dispositiu. Només se’n desa el nom.',
    note: 'Explicació',
    missingType: 'Triï quin document és.',
    missingOrigin: 'Escrigui el centre i el dia.',
    future: 'El dia no pot ser posterior a avui.',
    missingFile: 'Triï un fitxer.',
    send: 'Enviar el document',
    sent: 'Document enviat. Ara l’han de revisar l’equip mèdic i ciberseguretat.',
    list: 'Historial de documents registrats',
    empty: 'Encara no hi ha cap document registrat.',
    from: (center: string, date: string) => `${center}, ${dateWithYear(date)}`,
    reviewed: (review: Review | null) => reviewed(review, 'Registrat. Revisat per l’equip'),
    security: 'Revisat per ciberseguretat (simulació)',
    hospital: 'Documents de l’hospital',
  },

  devices: {
    title: 'Dispositius',
    crumb: 'Inici › Dispositius',
    intro: 'Registri els aparells que fa servir (comprats per vostè o recomanats pel metge). Les dades només es registren si vostè i l’equip mèdic hi esteu d’acord. L’app no s’hi connecta.',
    newTitle: 'Nou dispositiu',
    pick: 'Triï el tipus',
    add: 'Afegir un dispositiu',
    steps: { type: 'Tipus', model: 'Marca i model', origin: 'Qui l’ha proposat?' },
    type: {
      watch: 'Rellotge intel·ligent', band: 'Polsera d’activitat', tablet: 'Tauleta o app de proves de memòria',
      blood_pressure: 'Tensiòmetre', pill_box: 'Pastiller electrònic', other: 'Un altre dispositiu',
    } satisfies Record<DeviceType, string>,
    model: 'Marca i model',
    modelExample: 'Ho pot trobar a la capsa o al darrere.',
    since: 'Des de quan el fa servir',
    origin: { own: 'L’he comprat jo', team: 'M’ho ha dit el metge' } satisfies Record<DeviceOrigin, string>,
    missingType: 'Triï el tipus de dispositiu.',
    missingModel: 'Escrigui la marca i el dia.',
    missingOrigin: 'Triï qui l’ha proposat.',
    send: 'Desar el dispositiu',
    sent: 'Desat. L’equip l’ha d’acceptar.',
    empty: 'Encara no ha afegit cap dispositiu.',
    list: 'Els seus dispositius',
    detail: (model: string, since: string) => `${model}. Des del ${dateWithYear(since)}.`,
    reviewed: (review: Review | null) => (review ? `Acceptat per l’equip, ${formatDayLong(review.at)}` : 'Pendent que l’equip l’accepti'),
    remove: 'Treure’l',
    removeLabel: (model: string) => `Treure ${model}`,
    removeTitle: (model: string) => `Vol treure ${model}?`,
    removeYes: 'Sí, treure’l',
    removeNo: 'No, deixar-lo',
  },

  study: {
    title: 'El meu estudi',
    hubTitle: 'Estudi',
    crumb: 'Inici › Els meus assajos',
    now: 'En curs ara',
    finished: 'Acabat',
    from: (from: string, to: string | null) =>
      to ? `Del ${dateWithYear(from)} al ${dateWithYear(to)}` : `Des del ${dateWithYear(from)}`,
    team: 'L’equip',
    places: 'On es fa',
    treatment: 'El tractament',
    tests: 'Les proves',
    previous: 'Estudis anteriors',
    mine: 'Els meus assajos',
    current: 'Estudi d’ara',
    example: 'Noms i estudis anteriors: dades d’exemple.',
    search: 'Buscar les dades de l’estudi',
    query: 'Què busca?',
    queryExample: 'Per exemple: ressonància',
    filters: 'Buscar per estudi, medicació, lloc o prova',
    trial: 'Assaig',
    medication: 'Medicació',
    place: 'Lloc',
    test: 'Prova',
    any: 'Pendent de seleccionar',
    results: (n: number) => (n === 1 ? '1 resultat' : `${n} resultats`),
    none: 'No hem trobat res. Provi amb una altra paraula.',
    clear: 'Treure la cerca i els filtres',
  },

  steps: { position: (n: number, total: number) => `Pas ${n} de ${total}`, next: 'Continuar', previous: 'Enrere', cancel: 'Cancel·lar' },

  help: {
    crumb: 'Inici › Ajuda',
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
    hubTitle: 'Familiars i autoritzacions',
    crumb: 'Inici › Familiars i autoritzacions',
    intro: 'Pot donar accés a un familiar o a qui l’acompanya. Vostè decideix què pot fer. Mai no veurà el seu diari ni les seves consultes.',
    empty: 'Encara no ha afegit ni autoritzat ningú.',
    listTitle: 'Els meus familiars i el seu accés',
    addTitle: 'Afegir i autoritzar un familiar',
    pick: 'Triï la relació',
    hasAccess: 'Té accés',
    call: (name: string) => `Trucar a ${name}`,
    calling: (name: string) => `Trucant a ${name}…`,
    callSimulated: 'Simulació: no es fa cap trucada real.',
    hangUp: 'Penjar',
    code: 'Codi per entrar:',
    lastLogin: (day: string) => `Última entrada: ${day}.`,
    neverLogin: 'Encara no ha entrat mai.',
    can: 'Què pot fer?',
    permission: {
      view_agenda: 'Veure la meva agenda', receive_reminders: 'Rebre recordatoris',
      manage_appointments: 'Gestionar les meves cites',
    } satisfies Record<PortalPermission, string>,
    saved: 'Canvi desat.',
    remove: 'Treure l’accés',
    removeTitle: (who: string) => `Vol treure l’accés a ${who}?`,
    removeDetail: 'Deixarà de veure l’agenda ara mateix. El codi ja no servirà.',
    removeYes: 'Sí, treure l’accés',
    removeNo: 'No, deixar-ho com està',
    add: 'Afegir una persona',
    who: 'Relació',
    contact: 'Com es diu?',
    name: 'Nom',
    phone: 'Telèfon',
    phoneHelp: 'Per trucar-li des de l’aplicació. No és obligatori.',
    emergency: 'És el meu contacte d’emergència',
    isEmergency: 'Contacte d’emergència',
    personal: 'El nom i el telèfon només els veu vostè.',
    missingName: 'Escrigui el nom.',
    cardTitle: (name: string, label: string, relation: string) => (name ? `${name}, ${lowerFirst(relation)}` : label),
    relation: {
      daughter: 'Filla', son: 'Fill', partner: 'Parella', sibling: 'Germà o germana', carer: 'Persona cuidadora',
      other: 'Un altre familiar o una amistat',
    } satisfies Record<Relation, string>,
    missing: 'Triï la relació.',
    give: 'Autoritzar',
    cancel: 'Tornar sense afegir ningú',
    added: (who: string, code: string) =>
      `${who} ja té accés amb els permisos que ha triat. Els pot canviar o retirar quan vulgui. El codi per entrar és ${code}; a la demostració, la contrasenya és la mateixa que la seva.`,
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
    neutral: 'Visita a l’hospital',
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
    notFoundCrumb: 'Inici',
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
