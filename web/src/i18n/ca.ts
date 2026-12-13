import { formatList, lowerFirst } from '@/lib/text'

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const notice = (hours: number) =>
  hours < 72 ? count(hours, 'hora', 'hores') : count(Math.floor(hours / 24), 'dia', 'dies')

/** Tots els textos de la interfície. Els textos lliures (motius, títols, causes) venen de l'API. */
export const ca = {
  app: { name: 'La Meva Ruta', unit: 'Unitat de Memòria', skipToContent: 'Ves al contingut' },

  nav: {
    label: 'Menú principal',
    collapse: 'Plegar el menú',
    expand: 'Desplegar el menú',
    control: 'Centre de control',
    agenda: 'Agenda',
    incidents: 'Imprevistos',
    participants: 'Pacients',
    doctors: 'Gestió de metges',
    capacity: 'Dispositius mèdics',
    my_day: 'El meu dia',
    studies: 'Estudis',
    audit: 'Registre',
    chat: 'Xat',
    pendingDecisions: (n: number) => (n === 1 ? '1 decisió pendent' : `${n} decisions pendents`),
  },

  header: {
    studyLabel: 'Estudi',
    allStudies: 'Tots els estudis',
    simulatedDate: (text: string) => `Data simulada: ${text}`,
    loggedIn: (time: string) => `Entrada avui a les ${time}`,
    userMenu: 'Menú de l’usuari',
  },

  search: {
    placeholder: 'Cerca un participant, recurs o cita',
    results: 'Resultats de la cerca',
    participants: 'Participants',
    resources: 'Recursos',
    appointments: 'Cites',
    loading: 'Cercant…',
    empty: (text: string) => `No s’ha trobat res amb «${text}».`,
    error: 'La cerca no funciona ara mateix.',
  },

  notices: {
    title: 'Avisos',
    open: (n: number) => (n === 0 ? 'Avisos' : `Avisos, ${count(n, 'obert', 'oberts')}`),
    empty: 'No tens cap avís.',
    all: 'Veure tots els imprevistos',
    messages: (participant: string, diary: number, questions: number, shared: number) => {
      const parts = [
        ...(diary > 0 ? [count(diary, 'anotació', 'anotacions')] : []),
        ...(questions > 0 ? [count(questions, 'consulta', 'consultes')] : []),
        ...(shared > 0 ? [count(shared, 'document o dispositiu', 'documents o dispositius')] : []),
      ]
      return `${participant}: ${formatList(parts)} ${diary + questions === 0 ? (shared === 1 ? 'nou' : 'nous') : diary + questions + shared === 1 ? 'nova' : 'noves'}`
    },
  },

  demo: {
    noSolution: 'Afegir un cas sense solució',
    more: 'Altres opcions',
    noSolutionDone: 'Cas afegit: és a Imprevistos.',
    reset: 'Restablir les dades de la demo',
    resetSure: 'Segur? Es perd tot el que s’ha fet',
    resetDone: 'Dades restablertes.',
    failed: 'No s’ha pogut fer l’acció de la demo.',
  },

  login: {
    title: 'Amb quin rol vols entrar?',
    intro: 'Demo amb dades sintètiques. Cada rol veu només el que li toca.',
    failed: 'No s’ha pogut entrar.',
    users: {
      coordinacio: { name: 'Coordinació', detail: 'Ho veu tot, tria alternatives i importa estudis.' },
      'resp-nps': { name: 'Responsable Metge', detail: 'Veu la seva secció i n’edita la disponibilitat.' },
      neu01: { name: 'Neurologia 1', detail: 'Treballa amb el seu dia i valida les seves visites.' },
      direccio: { name: 'Direcció', detail: 'Consulta tota la informació, sense canviar res.' },
    },
  },

  status: {
    loading: 'Carregant…',
    errorTitle: 'No s’han pogut carregar les dades',
    retry: 'Tornar-ho a provar',
    noAccessTitle: 'El teu rol no té accés a aquesta pantalla',
    noAccessDetail: 'Si la necessites, demana-ho a coordinació.',
    notFoundTitle: 'Aquesta pàgina no existeix',
    notFoundDetail: 'Potser l’adreça no és correcta.',
    crashTitle: 'Alguna cosa ha fallat',
    crashDetail: 'Torna a carregar la pàgina per continuar.',
    goHome: 'Anar a l’inici',
    close: 'Tancar',
  },

  errors: {
    network: 'No s’ha pogut connectar amb el servidor.',
    unexpected: 'El servidor ha respost amb un error inesperat.',
  },

  urgency: {
    critical: 'Urgent',
    conflict: 'Conflicte',
    pending_validation: 'Per validar',
    operational: 'Operatiu',
    preventive: 'Avís',
    info: 'Informatiu',
    request: 'Petició',
  },

  control: {
    title: (n: number, decides: boolean) =>
      n === 0
        ? 'No hi ha res pendent de decidir'
        : decides
          ? `Tens ${count(n, 'decisió pendent', 'decisions pendents')}`
          : `Hi ha ${count(n, 'decisió pendent', 'decisions pendents')}`,
    urgentToday: (time: string) => `La més urgent afecta les cites d’avui a partir de les ${time}.`,
    urgentTomorrow: (time: string) => `La més urgent afecta les cites de demà a partir de les ${time}.`,
    urgentLater: (day: string, time: string) => `La més urgent afecta les cites de ${day} a partir de les ${time}.`,
    nextAppointment: (text: string) => `La propera cita és ${text}.`,
    noIncidents: 'No hi ha cap imprevist obert',
    incidents: 'Imprevistos oberts',
    participants: 'Progrés dels pacients',
    participantsSummary: (screening: number, reviewed: number) =>
      `${screening} en selecció, ${count(reviewed, 'revisat', 'revisats')} avui`,
    noParticipants: 'Aquest estudi encara no té participants',
    sideLabel: 'Avui i capacitat',
    today: 'Avui a l’hospital',
    todaySummary: (n: number, people: string) => `${count(n, 'cita', 'cites')} de ${people}.`,
    todayEmpty: 'Avui no hi ha cap cita.',
    petFull: (month: string) => `PET plena tot ${/^[aeiou]/.test(month) ? 'l’' : 'el '}${month}`,
    petTitle: 'Ocupació de la PET',
    petNextFree: (day: string) => `Una cancel·lació no es pot recol·locar abans del ${day}.`,
    slots: (used: number, total: number) => `${used} de ${total}`,
    openCapacity: 'Obrir capacitat',
  },

  participants: {
    columns: {
      code: 'Pacient', progress: 'Recorregut / fases', study: 'Estudi', next: 'Propera cita', situation: 'Situació', reviewed: 'Revisat',
    },
    progress: (closed: number, total: number, current: string) =>
      `${closed} de ${total} visites tancades, ara a ${current}`,
    noNext: 'Sense cites',
    situation: { ok: 'Programada', affected: 'Cita afectada', change_requested: 'Demana un canvi' },
    markReviewed: (id: string) => `Marcar ${id} com a revisat`,
    reviewedBy: (id: string, by: string, when: string) => `${id}, revisat per ${by}, ${when}`,
  },

  appointment: {
    proposed: 'Proposada', scheduled: 'Programada', confirmed: 'Confirmada', in_progress: 'En curs',
    done: 'Feta', cancelled: 'Cancel·lada', conflict: 'En conflicte',
  },

  agenda: {
    title: (when: string) => `Agenda, ${when}`,
    view: 'Vista',
    views: { day: 'Dia', week: 'Setmana' },
    groupBy: 'Agrupar',
    patient: 'Pacient',
    allPatients: 'Tots els pacients',
    dragHint: 'Arrossegueu una cita a un altre dia, hora o recurs per moure-la. Es comprova el forat i les regles abans de confirmar.',
    groups: { resource: 'Per recurs', staff: 'Per professional', participant: 'Per pacient', study: 'Per estudi' },
    previousWeek: 'Setmana anterior',
    nextWeek: 'Setmana següent',
    days: 'Dies de la setmana',
    today: (day: string) => `${day}, avui`,
    appointments: (n: number) => count(n, 'cita', 'cites'),
    noService: 'Sense servei',
    noServiceToday: 'Sense servei aquest dia',
    notPublished: 'Encara no hi ha calendari publicat per a aquesta setmana. No s’hi poden programar cites.',
    focusHint: (who: string) => `Destacades les visites i els espais reservats de ${who}. La resta es veu de fons.`,
    empty: 'No hi ha cites en aquestes dates',
    unavailable: 'No disponible',
    free: 'Lliure',
    margin: (n: number) => `Marge de ${n} min`,
    availableRanges: (ranges: string[]) =>
      ranges.length === 0 ? 'Sense servei aquest dia.' : `Disponible ${formatList(ranges)}.`,
    range: (text: string) => `de ${text}`,
    blocked: (reason: string, until: string) => `${reason}, fins a les ${until}`,
    spaces: (n: number, conflicts: number) =>
      `Espais: ${n} sales i boxes, ${conflicts === 0 ? 'cap conflicte' : count(conflicts, 'conflicte', 'conflictes')}`,
    legend: 'Llegenda',
    conflictBanner: (n: number, activity: string | null, cause: string) => {
      const what = activity ? ` ${/^[aeiou]/i.test(activity) ? 'd’' : 'de '}${lowerFirst(activity)}` : ''
      return `${count(n, 'cita', 'cites')}${what} no es ${n === 1 ? 'pot' : 'poden'} fer: ${cause}`
    },
    blockCause: (resource: string, reason: string, range: string) =>
      `${resource} no està disponible de ${range} (${lowerFirst(reason)}).`,
    tone: {
      scheduled: 'Programada', confirmed: 'Confirmada', conflict: 'En conflicte', proposed: 'Proposada',
      done: 'Feta', request: 'Demana un canvi', in_progress: 'En curs', cancelled: 'Cancel·lada',
    },
    describe: (who: string, what: string, when: string, state: string) => `${who}, ${what}, ${when}, ${state}`,
    panel: {
      label: 'Detall de la cita',
      close: 'Tancar el detall',
      rule: (rule: string) => `La regla ${rule} no permet fer la cita.`,
      requested: 'El participant ha demanat canviar-la o anul·lar-la.',
      scheduled: 'Programat',
      when: (day: string, range: string) => `${day}, de ${range}`,
      validated: 'Validat',
      validatedBy: (by: string, at: string) => `${by}, ${at}`,
      notValidated: 'Encara no',
      participantConfirmed: 'Confirmada pel participant',
      with: 'Amb',
      where: 'On',
      place: (name: string, building: string) => `${name}, edifici ${building}`,
      report: 'Informe previst',
      reportReady: 'Disponible',
      reportReviewed: 'Revisat',
      neededBy: 'Cal abans de',
      window: (visit: string) => `Finestra de la ${visit}`,
      noWindow: 'Encara no està calculada: falta la data de D0.',
      windowDetail: (from: string, to: string, at: string) => `Del ${from} al ${to}. La cita és el ${at}.`,
      move: 'Moure a mà',
      moved: 'Cita moguda. El canvi és al registre.',
    },
  },

  move: {
    title: (who: string, what: string) => `Moure ${who}, ${what}`,
    current: (when: string) => `Ara és ${when}.`,
    day: 'Dia',
    time: 'Hora d’inici',
    ends: (time: string) => `Acaba a les ${time}`,
    resource: (kind: 'staff' | 'equipment' | 'space') =>
      ({ staff: 'Professional', equipment: 'Equip', space: 'Espai' })[kind],
    untouched: 'Canvia el dia, l’hora o el recurs per comprovar si hi cap.',
    checking: 'S’està comprovant…',
    allowed: (rules: string[]) => `Es pot moure. Comprovat: ${formatList(rules)}.`,
    notAllowed: 'No es pot moure aquí',
    example: 'Dades d’exemple: l’API simulada només comprova R07, no la resta de regles.',
    affected: (people: string[]) => `Afecta ${formatList(people)}.`,
    reason: 'Motiu del canvi, obligatori',
    whyTitle: 'Per què es canvia la visita?',
    whyHint: 'Tria un motiu o escriu-lo. Queda registrat i s’avisa el pacient.',
    quickReasons: [
      'Petició del pacient',
      'El pacient no pot venir',
      'Professional no disponible',
      'Equip avariat',
      'Equip o espai no disponible',
      'Reorganització de l’agenda',
      'Resultat pendent d’una prova prèvia',
    ],
    blockedHint: 'Tria un altre dia, hora o recurs. La visita es queda on és fins que el canvi sigui possible.',
    reasonMissing: 'Escriu el motiu per poder moure la cita.',
    submit: (n: number) => `Moure i avisar ${count(n, 'participant', 'participants')}`,
    cancel: 'Deixar-la on és',
  },

  incidents: {
    title: 'Imprevistos',
    detail: 'Ordenats per urgència. L’agenda no canvia fins que una persona ho aprova.',
    action: {
      choose_alternative: 'Triar alternativa',
      find_options: 'Buscar opcions',
      send_reminder: 'Enviar recordatori',
      review_cause: 'Revisar la causa',
    },
    see: 'Veure el detall',
    reminded: (time: string) => `Enviat a les ${time}`,
  },

  incident: {
    moveCount: (n: number) => `Cal tornar a programar ${count(n, 'cita', 'cites')}.`,
    unchanged: (decides: boolean) =>
      decides
        ? 'L’agenda no canvia fins que aprovis una alternativa.'
        : 'L’agenda no canvia fins que coordinació aprovi una alternativa.',
    compareLabel: 'Alternatives',
    compareHint: 'Compara només el que canvia entre alternatives',
    singleHint: 'Només hi ha una alternativa vàlida',
    sameInAll: (parts: string[]) => `Igual en totes: ${formatList(parts)}.`,
    priority: {
      fewer_changes: 'Menys canvis',
      earliest: 'Primera data possible',
      more_notice: 'Més marge d’avís',
      fewer_days: 'Menys dies presencials',
    },
    metric: {
      dayChanges: 'Cites que canvien de dia',
      /** Les proves d'imatge són femenines; amb proves barrejades, text genèric. */
      lastActivity: (name: string | null) =>
        name && /^(Ressonància|PET)/.test(name) ? `Última ${lowerFirst(name)} feta` : 'Última prova feta',
      addedWait: 'Espera afegida',
      minNotice: 'Temps d’avís mínim',
      moved: 'Cites mogudes',
      confirmedMoved: 'Cites confirmades mogudes',
      extraDays: 'Dies presencials de més',
      others: 'Altres participants afectats',
      buildings: 'Canvis d’edifici de més',
      peakUse: 'Recurs més ple',
    },
    none: 'Cap',
    minutes: (n: number) => `${n} min`,
    /** A partir de tres dies, les hores ja no es llegeixen bé. */
    hours: (n: number) => notice(n),
    same: {
      dayChanges: (people: string[]) =>
        people.length === 0 ? 'cap cita canvia de dia' : `canvia de dia ${formatList(people)}`,
      lastActivity: (day: string) => `última prova el ${day}`,
      addedWait: (n: number) => `${n} min d’espera afegida`,
      minNotice: (n: number) => `${notice(n)} d’avís mínim`,
      moved: (n: number) => count(n, 'cita moguda', 'cites mogudes'),
      confirmedMoved: (n: number) => (n === 0 ? 'cap de confirmada' : `${n} de ${n === 1 ? 'confirmada' : 'confirmades'}`),
      extraDays: (n: number) => (n === 0 ? 'cap dia presencial més' : `${count(n, 'dia presencial', 'dies presencials')} més`),
      others: (people: string[]) =>
        people.length === 0 ? 'cap altre participant afectat' : `també afecta ${formatList(people)}`,
      buildings: (n: number) => (n === 0 ? 'cap canvi d’edifici més' : `${count(n, 'canvi', 'canvis')} d’edifici més`),
      peakUse: (value: string) => `el recurs més ple és ${value}`,
    },
    changesWith: (name: string) => `Què canvia amb «${name}»`,
    columns: { participant: 'Participant', activity: 'Prova', before: 'Abans', after: 'Després', effect: 'Efecte' },
    checksOk: (first: string, last: string) => `${first} a ${last} comprovades, cap incompliment`,
    checksFailed: (rules: string) => `No compleix ${rules}`,
    checksPending: 'Encara no s’ha validat',
    calculatedBy: (ms: number) =>
      `Alternatives calculades pel motor sobre l’agenda actual en ${(ms / 1000).toLocaleString('ca', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s. Cada una ha passat les 12 regles.`,
    exampleChecks: 'Dades d’exemple: aquestes comprovacions no venen del validador real.',
    reason: 'Motiu del canvi, obligatori',
    reasonMissing: 'Escriu el motiu per poder aprovar o rebutjar.',
    decideReason: 'Motiu, obligatori',
    decideReasonMissing: 'Escriu el motiu per poder decidir.',
    reasonIsRead: 'El participant llegirà aquest motiu si rebutges la petició.',
    participantNote: (note: string) => `Nota del participant: «${note}»`,
    approve: (n: number) => `Aprovar i avisar ${count(n, 'participant', 'participants')}`,
    rejectAll: 'Rebutjar totes',
    rejectRequest: 'Rebutjar la petició',
    confirmCancellation: 'Confirmar l’anul·lació',
    rejectReason: 'Motiu del rebuig, obligatori',
    calculating: 'S’estan calculant les alternatives',
    calculatingDetail: 'Trigarà uns segons. Pots continuar amb una altra feina.',
    expired: 'L’agenda ha canviat des que es van calcular les alternatives',
    expiredDetail: 'Ja no es poden aprovar. Cal tornar-les a calcular amb l’agenda actual.',
    recalculate: 'Tornar a calcular',
    approved: 'Alternativa aprovada',
    cancelled: 'Anul·lació confirmada',
    cancelledDetail: 'Els recursos han quedat lliures i les proves, per programar.',
    movedByHand: 'Cites mogudes a mà',
    rejected: 'Proposta rebutjada',
    rejectedDetail: 'L’agenda no ha canviat. Les cites afectades segueixen pendents de resoldre.',
    rejectedRequestDetail: 'Les cites es mantenen com estaven.',
    decision: { by: 'Qui ho ha decidit', at: 'Quan', chosen: 'Alternativa', reason: 'Motiu' },
    openAudit: 'Veure-ho al registre',
    backToControl: 'Tornar al Centre de control',
    noAlternatives: 'No hi ha cap alternativa calculada',
    noAlternativesDetail: 'Es pot moure cada cita a mà des de l’agenda.',
    openAgenda: 'Obrir l’agenda',
    noFit: 'Cap de les alternatives hi cap amb l’agenda actual',
    whatToDo: 'Què pots fer',
    actionButton: (kind: string, participant: string) =>
      ({
        ask_participant: `Contactar amb ${participant}`,
        refer_to_team: 'Derivar el cas',
        extraordinary_slot: 'Proposar franja extra',
        swap: 'Buscar un intercanvi',
      })[kind] ?? kind,
    actionDialog: 'Quedarà registrat que te n’encarregues. La web no avisa ningú i l’agenda no canvia.',
    actionNote: 'Nota, opcional',
    actionConfirm: 'Registrar que me n’encarrego',
    actionTaken: (by: string, time: string) => `${by}, ${time}`,
    remindSection: 'Recordar a la secció que actualitzi el calendari',
    cancel: 'Tornar',
  },

  cause: {
    visit: (name: string) =>
      /^Basal/.test(name)
        ? 'visita basal'
        : /^Setmana/.test(name)
          ? `visita de la ${lowerFirst(name)}`
          : `visita de ${lowerFirst(name)}`,
    daysTitle: (n: number, visit: string) =>
      n === 0
        ? `No hi ha cap dia possible per a la ${visit}`
        : n === 1
          ? `Només hi ha un dia possible per a la ${visit}`
          : `Hi ha ${n} dies possibles per a la ${visit}`,
    window: (range: string) => `La finestra de la visita va ${range}.`,
    onlyDay: (participant: string, day: string) => `L’únic dia que ${participant} pot venir és ${day}.`,
    canCome: 'Pot venir',
    cannotCome: 'No pot',
    timeTitleOneDay: 'Les proves no caben en un sol dia',
    timeTitle: 'Falta temps per a les proves',
    timeDetail: (visit: string, needed: number, participant: string, max: number) =>
      `La ${visit} suma ${needed} minuts de proves obligatòries. ${participant} en pot fer ${max} al dia com a màxim.`,
    dailyMax: (participant: string) => `Màxim diari de ${participant}`,
    available: 'Temps disponible',
    needed: 'Proves obligatòries',
    resource: (id: string) => `Recurs que limita: ${id}.`,
    rules: (list: string[]) =>
      `Regles implicades: ${formatList(list)}. El sistema no les relaxa mai automàticament.`,
    ruleName: {
      R01: 'consentiment', R02: 'finestra', R03: 'ordre de les proves', R04: 'tancament de la selecció',
      R05: 'autorització', R06: 'PET tau', R07: 'recursos', R08: 'màxim diari', R09: 'disponibilitat',
      R10: 'reprogramació', R11: 'sense solució', R12: 'ordre de les visites',
    } as Record<string, string>,
  },

  audit: {
    title: 'Registre',
    export: 'Exportar en CSV',
    tabs: { changes: 'Canvis', accesses: 'Accessos', load: 'Càrrega de recursos' },
    load: {
      title: 'Càrrega de recursos',
      period: (range: string) => `Les quatre setmanes vinents, ${range}. Inclou els 10 minuts de marge després de cada cita. El temps lliure pot ser massa curt per a una prova sencera: els forats que queden són a Capacitat.`,
      resource: 'Professional o equip',
      use: 'Ocupació',
      hours: 'Hores ocupades',
      of: (used: number, total: number) => `${used} de ${total} h`,
    },
    filters: {
      date: 'Període', today: 'Avui', week: 'Aquesta setmana', all: 'Tot el registre',
      participant: 'Participant', allParticipants: 'Tots els participants',
      actor: 'Qui', everyone: 'Tothom',
    },
    columns: { at: 'Hora', actor: 'Qui', what: 'Què ha passat', affects: 'Afecta' },
    appointments: (n: number) => count(n, 'cita', 'cites'),
    footer: 'Els registres no es poden editar ni esborrar.',
    empty: 'No hi ha cap registre amb aquests filtres',
    clear: 'Treure els filtres',
    detailLabel: 'Detall del registre',
    detail: {
      at: 'Quan', actor: 'Qui', reason: 'Motiu', before: 'Abans', after: 'Després', impact: 'Impacte', validation: 'Validació humana',
    },
    validation: {
      not_needed: 'No en necessita', pending: 'Falta una decisió', approved: 'Validat', rejected: 'Rebutjat',
    },
    openIncident: 'Obrir l’imprevist',
    csv: ['Data', 'Hora', 'Qui', 'Què ha passat', 'Detall', 'Afecta', 'Abans', 'Després', 'Motiu', 'Impacte', 'Validació'],
  },

  capacity: {
    free: 'Lliure',
    atRisk: 'en risc',
    /** PET i RM són femenines: "La PET no té…" */
    full: (equipment: string, until: string | null) =>
      `La ${equipment} no té cap forat lliure${until ? ` fins ${until}` : ' en les properes setmanes'}`,
    untilDay: (day: string) => `al ${day}`,
    untilWeek: (day: string) => `a la setmana ${/^(1|11) /.test(day) ? 'de l’' : 'del '}${day}`,
    notFull: 'Hi ha forats lliures de PET i de ressonància',
    /** "Els 14 forats de febrer estan ocupats: 10 de PET amiloide i 4 de PET tau." */
    monthFull: (n: number, month: string, parts: string[]) =>
      `Els ${n} forats ${/^[aeiou]/.test(month) ? 'd’' : 'de '}${month} estan ocupats: ${formatList(parts)}.`,
    monthPart: (n: number, activity: string) => `${n} de ${activity}`,
    explain: 'Cada casella és una prova sencera.',
    weeks: (name: string) => `Forats de ${name} per setmana`,
    used: (used: number, total: number) => `${used} de ${total}`,
    usedBy: (people: string[]) => (people.length === 0 ? 'Cap ocupat' : `Ocupats: ${formatList(people)}`),
    empty: 'Encara no hi ha dades de capacitat',
    risks: (n: number) => `${count(n, 'participant', 'participants')} en risc`,
    noRisks: 'Cap participant en risc',
    noRisksDetail: 'Tothom té forat per a les proves que encara ha de fer.',
    riskTitle: (participant: string, equipment: string) => `${participant} es quedaria sense ${equipment}`,
    sections: 'Disponibilitat per secció',
    columns: { name: 'Secció', updated: 'Actualitzada', actions: 'Accions' },
    calendarOf: (month: string) => `Calendari ${/^[aeiou]/.test(month) ? 'd’' : 'de '}${month}`,
    updatedToday: (time: string) => `Avui, ${time}`,
    calendar: { ok: 'Al dia', missing: 'Pendent' },
    edit: 'Editar franges',
    editLabel: (section: string) => `Editar franges de ${section}`,
  },

  block: {
    title: (section: string) => `Tancar una franja de ${section}`,
    detail: 'La franja deixa d’estar disponible. Les cites que ja hi ha no es mouen soles.',
    resource: 'Recurs',
    day: 'Dia',
    from: 'Des de les',
    to: 'Fins a les',
    alreadyClosed: (range: string, reason: string) => `Ja està tancat de ${range} (${lowerFirst(reason)}).`,
    reason: 'Motiu, obligatori',
    reasonMissing: 'Escriu el motiu per poder tancar la franja.',
    incomplete: 'Omple el dia i les hores per veure quines cites queden afectades.',
    wrongOrder: 'L’hora final ha de ser posterior a la inicial.',
    checking: 'S’estan buscant les cites afectades…',
    none: 'Cap cita afectada',
    affected: (n: number) => `${count(n, 'cita queda', 'cites queden')} en conflicte`,
    affectedDetail: 'S’obrirà un imprevist perquè coordinació decideixi. Fins llavors, l’agenda no canvia.',
    submit: 'Tancar la franja',
    submitWithIncident: 'Tancar i obrir un imprevist',
    cancel: 'No tancar res',
    done: (resource: string, when: string) => `${resource}: franja tancada ${when}.`,
    openIncident: 'Obrir l’imprevist',
  },

  studies: {
    title: 'Estudis',
    import: 'Petició d’inclusió d’estudi',
    empty: 'Encara no hi ha cap estudi',
    columns: { name: 'Estudi', version: 'Versió', participants: 'Pacients', period: 'Període de proves', status: 'Estat' },
    example: (name: string) => `${name}, estudi d’exemple`,
    participants: (n: number, phase: string | undefined) => (phase ? `${n} pacients, ${phase}` : `${n} pacients`),
    planned: (n: number) => count(n, 'previst', 'previstos'),
    selected: (n: number) => `${n} ${n === 1 ? 'pacient seleccionat' : 'pacients seleccionats'}`,
    selectedDetail: 'Detall de l’estudi seleccionat',
    phase: { screening: 'en selecció', treatment: 'en tractament', completed: 'completats', withdrawn: 'retirats' },
    noPeriod: 'Sense data d’inici',
    status: { active: 'Actiu', to_review: 'Per revisar', draft: 'Esborrany', archived: 'Arxivat' },
    continue: 'Continuar la revisió',
    continueLabel: (name: string) => `Continuar la revisió de ${name}`,
    activities: (name: string) => `Proves de ${name}`,
    activity: 'Prova',
    marks: { X: 'Obligatòria', O: 'Opcional', '-': 'No es fa' },
    optional: 'Opcional, si el participant hi accedeix',
    /** "dies" es diu un sol cop, a la primera visita. */
    days: (from: string, to: string, first: boolean) => `${first ? 'dies ' : ''}${from} a ${to}`,
    visit: (name: string) => name.replace(/^Setmana /, 'Setm. '),
    footnote: 'Els dies es compten des del D0 de cada participant.',
    rules: (n: number, first: string, last: string) =>
      n === 1
        ? `La regla obligatòria ${first} es comprova en cada canvi d’agenda.`
        : `Les ${n} regles obligatòries (${first} a ${last}) es comproven en cada canvi d’agenda.`,
    activated: (name: string, day: string) => `${name} activat, amb inici ${day}. Ha quedat al registre.`,
    saved: (name: string) => `${name} desat com a esborrany.`,
  },

  studyImport: {
    title: 'Importar un estudi',
    titleOf: (name: string) => `Importar ${name}`,
    steps: ['Pujar el fitxer', 'Revisar', 'Activar'],
    stepsLabel: 'Passos de la importació',
    done: 'fet',
    uploadTitle: 'Puja el protocol de l’estudi en JSON',
    uploadDetail:
      'Ha de tenir les visites amb les seves finestres, les proves, les regles i els participants previstos. Pujar-lo no activa res: abans el podràs revisar.',
    choose: 'Triar el fitxer',
    reading: 'S’està llegint el fitxer…',
    sample: 'Descarregar un fitxer d’exemple',
    notJson: (file: string) => `${file} no és un JSON vàlid.`,
    change: 'Canviar el fitxer',
    file: (name: string, version: string) => (version ? `${name}, versió ${version}` : name),
    correct: (visits: number, activities: number, participants: number) =>
      `Format correcte. ${formatList([
        count(visits, 'visita', 'visites'),
        count(activities, 'prova', 'proves'),
        count(participants, 'participant', 'participants'),
      ])}, sense identificadors repetits.`,
    errors: (n: number) => `${count(n, 'error', 'errors')} al fitxer`,
    errorsDetail: 'Corregeix el fitxer i torna’l a pujar. No s’ha desat res.',
    visits: 'Visites i proves que s’afegiran',
    rules: 'Regles pròpies de l’estudi',
    shared: 'Recursos compartits',
    clash: (studies: string[], resources: string[]) =>
      `Xoca amb ${formatList(studies)} ${formatList(resources.map((name) => `a la ${name}`))}`,
    sharedDetail: (name: string, months: string[]) =>
      `Els estudis fan servir els mateixos equips.${
        months.length === 0 ? '' : ` Aquests són els forats que queden si ${name} comença ${months.join(' o ')}.`
      }`,
    fit: { ok: 'Hi cap', no_fit: 'No hi cap', unknown: 'Per confirmar' },
    noFitIn: (month: string) => `No hi cap ${month}`,
    needed: 'Necessita a l’inici',
    slots: (n: number) => count(n, 'forat', 'forats'),
    unchanged: (studies: string[]) =>
      studies.length === 1
        ? `${studies[0]} no canvia: les seves cites es mantenen com estan.`
        : 'Els altres estudis no canvien: les seves cites es mantenen com estan.',
    saveDraft: 'Desar com a esborrany',
    activateIn: (month: string | null) => (month ? `Activar amb inici ${month}` : 'Activar l’estudi'),
    activateTitle: (name: string) => `Activar ${name}`,
    activateDetail: 'L’estudi passa a actiu i queda al registre. No es crea cap cita.',
    start: 'Data d’inici',
    startMissing: 'Tria la data d’inici.',
    startPast: 'La data d’inici ja ha passat.',
    beforeSuggested: (day: string) => `És abans de la data que proposa el sistema, ${day}.`,
    noSuggestion: 'El sistema no ha proposat cap data: comprova els recursos abans d’activar-lo.',
    unconfirmed: (names: string[]) => `Queda per confirmar: ${formatList(names)}.`,
    cancel: 'No activar encara',
    submit: 'Activar l’estudi',
  },

  participantList: {
    filters: { phase: 'Fase', situation: 'Situació', allPhases: 'Totes les fases', allSituations: 'Totes les situacions' },
    phase: { screening: 'Selecció', treatment: 'Tractament', completed: 'Completat', withdrawn: 'Retirat' },
    summary: (shown: number, total: number) =>
      shown === total ? count(total, 'pacient', 'pacients') : `${shown} de ${count(total, 'pacient', 'pacients')}`,
    empty: 'Cap participant amb aquests filtres',
    clear: 'Treure els filtres',
  },

  /** El que el participant escriu des del seu portal */
  messages: {
    diary: 'Diari',
    question: 'Consulta',
    document: 'Document',
    device: 'Dispositiu',
    questionTopic: { visit: 'Visita o prova', medication: 'Medicació', study: 'Estudi', illness: 'Malaltia', other: 'Altres' },
    documentType: {
      report: 'Informe mèdic', prescription: 'Recepta electrònica', blood_test: 'Analítica', imaging: 'Prova d’imatge',
      medication_list: 'Llista de medicació', specialist: 'Informe d’un altre especialista', other: 'Un altre document',
    },
    deviceType: {
      watch: 'Rellotge intel·ligent', band: 'Polsera d’activitat', tablet: 'Tauleta o app', blood_pressure: 'Tensiòmetre',
      pill_box: 'Pastiller', other: 'Un altre aparell',
    },
    deviceOrigin: { own: 'Comprat pel participant', team: 'Recomanat per l’equip' },
    since: (day: string) => `des del ${day}`,
    fileExample: 'A la demo només arriba el nom del fitxer.',
    salut: 'També a La Meva Salut (simulació)',
    confirmDocument: 'Confirmar el document',
    acceptDevice: 'Acceptar el dispositiu',
    accepted: (who: string, when: string) => `Acceptat per ${who}, ${when}`,
    topic: {
      sleep: 'Son', memory: 'Memòria', mood: 'Estat d’ànim', fall: 'Caiguda', headache: 'Mal de cap', dizziness: 'Mareig',
      new_medication: 'Medicació nova', emergency: 'Urgències', other: 'Altres',
    },
    severity: { mild: 'Lleu', moderate: 'Moderat', severe: 'Greu' },
    pending: 'Pendent',
    review: 'Marcar com a revisat',
    reviewed: (who: string, when: string) => `Revisat per ${who}, ${when}`,
    reply: 'Respondre',
    answer: 'Resposta, obligatòria',
    answerHint: 'El participant la llegirà al mòbil. No hi escriguis resultats ni diagnòstics.',
    answerMissing: 'Escriu la resposta.',
    answeredBy: (who: string, when: string) => `${who}, ${when}`,
    send: 'Enviar la resposta',
    cancel: 'Cancel·lar',
    empty: (participant: string) => `${participant} encara no ha anotat ni preguntat res`,
    emptyDetail: 'Aquí surten el diari, les consultes, els documents i els dispositius que envia des del mòbil.',
  },

  participant: {
    conflicts: (n: number) => `${count(n, 'cita', 'cites')} en conflicte`,
    requests: (n: number) => `Petició pendent: ${count(n, 'cita', 'cites')}`,
    facts: {
      study: 'Estudi', phase: 'Fase', d0: 'D0 previst', tau: 'PET tau', max: 'Màxim diari', companion: 'Acompanyant',
    },
    studyVersion: (study: string, version: string) => `${study}, versió ${version}`,
    d0: (day: string, range: string) => `${day} (possible ${range})`,
    noD0: (range: string) => `Per confirmar, possible ${range}`,
    tau: { accepted: 'Acceptada', refused: 'No acceptada', notEligible: 'No elegible' },
    minutes: (n: number) => `${n} min`,
    companion: { yes: 'Cal a les proves de memòria', no: 'No cal' },
    timeline: 'Línia temporal',
    noTimeline: 'Encara no hi ha línia temporal',
    noTimelineDetail: 'Les finestres de les visites es calculen a partir del D0, i encara no està confirmat.',
    window: (visit: string, range: string) => `${visit}, ${range}`,
    legend: { done: 'Feta', scheduled: 'Programada', request: 'Demana un canvi', conflict: 'En conflicte', window: 'Finestra de la visita', today: 'Avui' },
    tabs: {
      visits: 'Historial de visites', results: 'Resultats i tasques', notices: 'Avisos i peticions', messages: 'Diari, consultes i material', records: 'Registre clínic', history: 'Historial de canvis',
    },
    visitLabel: 'Visita',
    visitSummary: (done: number, total: number, window: string | null) =>
      `${done} de ${count(total, 'prova feta', 'proves fetes')}. ${window ? `Finestra ${window}.` : 'Finestra sense calcular.'}`,
    columns: { activity: 'Prova', scheduled: 'Programat', validated: 'Validat', result: 'Resultat', status: 'Estat' },
    today: (time: string) => `avui ${time}`,
    by: (who: string, when: string) => `${who}, ${when}`,
    pending: 'Pendent',
    waits: (n: number) => `Espera ${count(n, 'informe', 'informes')}`,
    notScheduled: 'Sense cita',
    toSchedule: 'Per programar',
    noVisitActivities: 'Aquesta visita encara no té cap prova',
    result: {
      none: 'No en genera', pending: 'Pendent', available: 'Rebut', reviewed: 'Revisat',
      expected: (when: string) => `Previst ${when}`,
    },
    resultColumns: { visit: 'Visita', report: 'Informe' },
    noResults: 'Encara no s’espera cap informe',
    noResultsDetail: 'Els informes surten aquí quan es fa la prova.',
    noTasks: 'Les tasques encara no tenen dades.',
    noNotices: 'No hi ha cap avís ni petició oberta',
    recordColumns: { id: 'Codi', type: 'Tipus', text: 'Descripció', visit: 'Visita', status: 'Estat' },
    recordType: { AE: 'Esdeveniment advers', CONMED: 'Medicació', NPS: 'Puntuació' },
    recordStatus: { active: 'Actiu', closed: 'Tancat', current: 'Vigent', recorded: 'Registrat' },
    noRecords: 'Encara no hi ha cap registre clínic',
    historyColumns: { at: 'Quan', actor: 'Qui', what: 'Què' },
    noHistory: 'Encara no hi ha cap canvi registrat',
  },

  myDay: {
    title: 'El meu dia',
    summary: (today: number, tomorrow: number, participants: string[]) => {
      const total = today + tomorrow
      if (total === 0) return 'No tens cap cita avui ni demà.'
      const days = [today > 0 && `${count(today, 'cita', 'cites')} avui`, tomorrow > 0 && (today > 0 ? `${tomorrow} demà` : `${count(tomorrow, 'cita', 'cites')} demà`)]
      const people = total === 1 ? 'amb' : total === 2 && participants.length === 1 ? 'totes dues amb' : 'amb'
      return `${formatList(days.filter((item) => item !== false))}, ${people} ${formatList(participants)}.`
    },
    appointments: 'Les meves cites',
    tomorrow: (time: string) => `Demà, ${time}`,
    place: (participant: string, place: string) => (place ? `${participant}, ${place}` : participant),
    circuit: (participant: string) => `Circuit de ${participant} en aquesta visita`,
    step: {
      done: (who: string) => `Feta, ${who}`,
      now: (who: string) => `Ara, ${who}`,
      at: (when: string, who: string) => `${when}, ${who}`,
      tomorrow: (time: string) => `Demà ${time}`,
      you: 'amb tu',
    },
    empty: 'Avui no tens cap visita',
    emptyDetail: 'Quan en tinguis una, aquí hi haurà la seva plantilla.',
    noForm: 'Aquesta cita encara no té plantilla',
    noFormDetail: 'S’obre quan comença la visita.',
    openParticipant: (id: string) => `Obrir la fitxa de ${id}`,
  },

  visitForm: {
    title: (visit: string, participant: string, specialty: string) => `${visit} de ${participant}, ${specialty}`,
    specialty: { neurology: 'neurologia', nursing: 'infermeria', neuropsychology: 'neuropsicologia' },
    detail: (study: string, version: string) => `Plantilla del protocol ${study}, versió ${version}.`,
    previous: (visit: string) => ` Les dades de la ${visit} ja hi són.`,
    status: { draft: 'Esborrany', validated: 'Validada' },
    print: 'Imprimir',
    optional: 'Opcional',
    notesPlaceholder: 'Escriu aquí el que vulguis deixar anotat per a la visita següent.',
    record: (id: string, text: string) => `${id}, ${lowerFirst(text)}`,
    wasActive: (visit: string) => `Seguia actiu a la ${visit}. Cal revisar-lo avui.`,
    isNew: 'Nou en aquesta visita.',
    closed: 'Tancat, a l’historial',
    event: { label: (id: string) => `Com està ${id}`, active: 'Segueix actiu', resolved: 'Resolt' },
    addEvent: 'Afegir un esdeveniment',
    newEvent: 'Què ha passat',
    newEventMissing: 'Descriu l’esdeveniment per poder-lo afegir.',
    add: 'Afegir',
    cancelAdd: 'No afegir res',
    medication: { label: (id: string) => `Canvis a ${id}`, same: 'Igual', changed: 'Ha canviat', stopped: 'Suspesa' },
    noItems: 'No n’hi ha cap.',
    missing: (events: string[], fields: string[]) =>
      `Falta ${formatList([
        ...(events.length > 0 ? [`indicar com està ${formatList(events)}`] : []),
        ...(fields.length > 0 ? [`omplir ${formatList(fields.map(lowerFirst))}`] : []),
      ])} per poder validar`,
    ready: 'Tot a punt per validar',
    saving: 'S’està desant…',
    saved: (time: string) => `Esborrany desat a les ${time}.`,
    onceValidated: 'Un cop validada, la visita queda registrada amb el teu nom.',
    validate: 'Validar la visita',
    validated: (by: string, time: string) => `Visita validada per ${by} a les ${time}. Ja no es pot canviar.`,
    retry: 'Tornar a desar',
  },

  titles: { incident: 'Resoldre imprevist' },
}
