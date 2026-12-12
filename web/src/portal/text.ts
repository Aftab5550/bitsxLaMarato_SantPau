import type { PortalVisitState } from '@/api/portal-contract'
import { formatDayLong, formatMonth } from '@/lib/dates'
import { upperFirst } from '@/lib/text'

/**
 * Textos del portal: de vostè, frases curtes, sense sigles ni codis.
 * El que s'explica de cada prova ve de l'API, perquè és de l'estudi.
 */
export const text = {
  app: 'La Meva Ruta',
  unit: 'Unitat de Memòria',
  skip: 'Ves al contingut',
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

  nav: { label: 'Menú', home: 'Inici', visits: 'Visites' },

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
    change_requested: 'Ha demanat un canvi. La cita es manté fins que l’equip li respongui.',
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
