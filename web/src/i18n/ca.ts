/** Tots els textos de la interfície. Els textos lliures (motius, títols, causes) venen de l'API. */
export const ca = {
  app: { name: 'La Meva Ruta', unit: 'Unitat de Memòria', skipToContent: 'Ves al contingut' },

  nav: {
    label: 'Menú principal',
    control: 'Centre de control',
    agenda: 'Agenda',
    incidents: 'Imprevistos',
    participants: 'Participants',
    capacity: 'Capacitat',
    my_day: 'El meu dia',
    studies: 'Estudis',
    audit: 'Registre',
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
    open: (n: number) => (n === 0 ? 'Avisos' : `Avisos, ${n} oberts`),
    empty: 'No tens cap avís.',
    all: 'Veure tots els imprevistos',
  },

  demo: {
    title: 'Demo',
    simulateE01: 'Simular E01, avaria de la RM',
    simulateE05: 'Simular E05, cas sense solució',
    reset: 'Restablir les dades',
    switchRole: 'Canviar de rol',
    failed: 'No s’ha pogut fer l’acció de la demo.',
  },

  login: {
    title: 'Amb quin rol vols entrar?',
    intro: 'Demo amb dades sintètiques. Cada rol veu només el que li toca.',
    failed: 'No s’ha pogut entrar.',
    users: {
      coordinacio: { name: 'Coordinació', detail: 'Ho veu tot, tria alternatives i importa estudis.' },
      'resp-nps': { name: 'Responsable de Neuropsicologia', detail: 'Veu la seva secció i n’edita la disponibilitat.' },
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

  capacity: { free: 'Lliure', atRisk: 'en risc' },

  pending: {
    title: 'Pantalla per construir',
    control: 'Aquí hi haurà les decisions per urgència, els participants, les cites d’avui i l’ocupació de la PET.',
    agenda: 'Aquí hi haurà l’agenda per recurs, de dia i de setmana, amb el detall de cada cita.',
    incidents: 'Aquí hi haurà la llista d’imprevistos oberts.',
    incident: 'Aquí es compararan les alternatives i s’aprovarà o es rebutjarà el canvi amb un motiu.',
    participants: 'Aquí hi haurà la llista de participants amb filtres.',
    participant: 'Aquí hi haurà la línia temporal i les visites del participant.',
    capacity: 'Aquí hi haurà els forats lliures per setmana i la disponibilitat de cada secció.',
    my_day: 'Aquí hi haurà les cites del dia i la plantilla de la visita.',
    studies: 'Aquí hi haurà els estudis i les proves de cada visita.',
    importStudy: 'Aquí s’importarà un estudi en tres passos: pujar, revisar i activar.',
    audit: 'Aquí hi haurà el registre de canvis, només de lectura.',
  },
  titles: { incident: 'Resoldre imprevist', participant: 'Fitxa del participant', importStudy: 'Importar estudi' },
}
