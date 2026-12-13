/**
 * Mapa de funcionalitats de La Meva Ruta (part de l'hospital).
 * Fet a partir de l'anàlisi del codi: rutes, permisos per rol, pantalles, components i API.
 * Només descriu l'aplicació; no canvia cap dada.
 */

export type RoleKey = 'direccio' | 'responsable' | 'coordinacio'
export type NodeKind = 'rol' | 'pantalla' | 'funcio' | 'dada' | 'comu'
export type EdgeKind = 'conte' | 'acces' | 'usa' | 'enllac'

export interface Community {
  id: string
  name: string
  color: string
}

export interface MapNode {
  id: string
  label: string
  community: string
  kind: NodeKind
  detail: string
  route?: string
  /** Rols que la poden fer servir. Si falta, s'hereta de la pantalla que la conté. */
  roles?: RoleKey[]
}

export interface MapEdge {
  from: string
  to: string
  kind: EdgeKind
}

export const ROLE_NAMES: Record<RoleKey, string> = {
  direccio: 'Direcció',
  responsable: 'Responsable Metge',
  coordinacio: 'Coordinació',
}

export const KIND_NAMES: Record<NodeKind, string> = {
  rol: 'Rol',
  pantalla: 'Pantalla',
  funcio: 'Funcionalitat',
  dada: 'Dades / API',
  comu: 'Element comú',
}

export const EDGE_NAMES: Record<EdgeKind, string> = {
  conte: 'Conté',
  acces: 'Accés del rol',
  usa: 'Fa servir dades',
  enllac: 'Porta a',
}

export const COMMUNITIES: Community[] = [
  { id: 'rols', name: 'Rols i accés', color: '#f28e2b' },
  { id: 'nav', name: 'Capçalera i navegació', color: '#a0cbe8' },
  { id: 'control', name: 'Centre de control', color: '#4e79a7' },
  { id: 'agenda', name: 'Agenda', color: '#59a14f' },
  { id: 'imprev', name: 'Imprevistos', color: '#e15759' },
  { id: 'pacients', name: 'Pacients', color: '#76b7b2' },
  { id: 'metges', name: 'Gestió de metges', color: '#edc948' },
  { id: 'capacitat', name: 'Dispositius mèdics', color: '#b07aa1' },
  { id: 'estudis', name: 'Estudis', color: '#ff9da7' },
  { id: 'registre', name: 'Registre i canvis', color: '#9c755f' },
  { id: 'xat', name: 'Xat', color: '#d4a6c8' },
  { id: 'dades', name: 'Dades i API simulada', color: '#bab0ac' },
  { id: 'meudia', name: 'El meu dia (fora del menú)', color: '#8cd17d' },
]

const ALL: RoleKey[] = ['direccio', 'responsable', 'coordinacio']
const NO_RESP: RoleKey[] = ['direccio', 'coordinacio']
const COORD: RoleKey[] = ['coordinacio']

type Opts = Pick<MapNode, 'route' | 'roles'>
const n = (id: string, label: string, community: string, kind: NodeKind, detail: string, opts: Opts = {}): MapNode => ({
  id, label, community, kind, detail, ...opts,
})

export const NODES: MapNode[] = [
  // Rols i accés
  n('rol-dir', 'Direcció', 'rols', 'rol', 'Consulta tota la informació sense canviar l’agenda. Té tauler propi, traçabilitat d’accessos i pot gestionar metges.', { roles: ['direccio'] }),
  n('rol-resp', 'Responsable Metge', 'rols', 'rol', 'Veu la seva secció (NPS) i n’edita la disponibilitat. No veu Gestió de metges ni Estudis.', { roles: ['responsable'] }),
  n('rol-coord', 'Coordinació', 'rols', 'rol', 'Ho veu tot: decideix alternatives, mou cites, crea cites, importa estudis i gestiona metges.', { roles: COORD }),
  n('login', 'Pantalla d’entrada', 'rols', 'pantalla', 'Tria del rol (Direcció, Responsable Metge, Coordinació) amb el logo de Sant Pau.', { route: '/entrar', roles: ALL }),
  n('login-modal', 'Inici de sessió simulat', 'rols', 'funcio', 'Correu, contrasenya (mínim 8 caràcters) i codi MFA de 6 xifres, amb errors en català. És una simulació.', { roles: ALL }),
  n('permisos', 'Permisos per rol', 'rols', 'comu', 'Defineix què pot veure i fer cada rol (veure pantalles, decidir imprevistos, moure cites, editar disponibilitat, importar estudis, gestionar metges).', { roles: ALL }),
  n('guards', 'Protecció de pantalles', 'rols', 'comu', 'Si el rol no té accés a una pantalla ho diu; també la pàgina «no existeix» i la d’error.', { roles: ALL }),
  n('logout', 'Sortir de la sessió', 'rols', 'funcio', 'Botó del menú lateral: tanca l’entrada al registre d’accessos i torna a la pantalla d’entrada.', { roles: ALL }),
  n('access-log', 'Registre d’accessos', 'rols', 'dada', 'Qui ha entrat, correu, hora d’entrada i temps dins. L’omple l’inici de sessió i el tanca «Sortir».', { roles: ALL }),
  n('demo-users', 'Persones fictícies', 'rols', 'dada', 'Nom fictici de la persona de cada rol, que surt a la capçalera.', { roles: ALL }),

  // Capçalera i navegació
  n('layout', 'Marc de l’aplicació', 'nav', 'comu', 'Carrega la sessió, posa el menú lateral i la capçalera, i el filtre d’estudi per a totes les pantalles.', { roles: ALL }),
  n('sidebar', 'Menú lateral', 'nav', 'comu', 'Pantalles permeses pel rol, comptador d’imprevistos, plegar/desplegar, sortir i logo de Sant Pau.', { roles: ALL }),
  n('header', 'Capçalera', 'nav', 'comu', 'Selector d’estudi, símbols d’avís, data, persona connectada i, a sota, el cercador.', { roles: ALL }),
  n('search', 'Cercador', 'nav', 'funcio', 'Sota la persona connectada: cerca un participant, recurs o cita i hi porta directament.', { roles: ALL }),
  n('study-select', 'Selector d’estudi', 'nav', 'funcio', 'Tots els estudis o un dels quatre del tauler de Direcció (NEURO-RUTA 02, ONC-024, CARD-012, DERM-016). Filtra l’agenda, els pacients i el registre.', { roles: ALL }),
  n('alert-symbols', 'Símbols d’avís', 'nav', 'funcio', 'A totes les pantalles: Imprevistos oberts, Metges de baixa i Canvis per comprovar, amb el número.', { roles: ALL }),
  n('header-date', 'Data del dia', 'nav', 'comu', 'Data de treball de la demo: 1 de febrer de 2027.', { roles: ALL }),
  n('user-menu', 'Persona i hora d’entrada', 'nav', 'comu', 'Nom de la persona, rol i hora d’entrada, a dalt a la dreta.', { roles: ALL }),
  n('logo-sp', 'Logo Sant Pau', 'nav', 'comu', 'Al menú lateral i a la pantalla d’entrada.', { roles: ALL }),
  n('map', 'Mapa de funcionalitats', 'nav', 'pantalla', 'Aquest graf: totes les seccions, funcions, rols i dependències de la web. S’obre amb el botó de la capçalera.', { route: '/mapa', roles: ALL }),

  // Centre de control
  n('control', 'Centre de control', 'control', 'pantalla', 'Pantalla d’inici de cada rol: un tauler propi a dalt i els passos del dia a sota.', { route: '/', roles: ALL }),
  n('guide', 'Passos del dia per rol', 'control', 'funcio', 'Llista plegable de tasques diàries de cada rol, amb check i hora, i drecera a la pantalla de cada pas.', { roles: ALL }),
  n('pending-chips', '«Pendent de» (5 dies)', 'control', 'funcio', 'Etiquetes dels passos que van quedar sense fer els 5 dies laborables anteriors.', { roles: ALL }),
  n('dir-dash', 'Tauler de Direcció', 'control', 'funcio', 'Visió general per a Direcció amb dades d’exemple.', { roles: ['direccio'] }),
  n('dir-kpi', 'KPIs de Direcció', 'control', 'funcio', 'Estudis actius (4), reclutament, compliment i ús de recursos.', { roles: ['direccio'] }),
  n('dir-chart', 'Gràfica de reclutament', 'control', 'funcio', 'Una línia per estudi (4 colors) i la mitjana, amb llegenda a la dreta.', { roles: ['direccio'] }),
  n('dir-tracking', 'Seguiment d’estudis', 'control', 'funcio', 'Progrés de cada estudi amb els mateixos colors que la gràfica.', { roles: ['direccio'] }),
  n('dir-centre', 'Selector de centre', 'control', 'funcio', 'Tots els centres, Edifici A o Edifici B.', { roles: ['direccio'] }),
  n('dir-reports', 'Veure informes', 'control', 'funcio', 'Botó per consultar els informes del tauler.', { roles: ['direccio'] }),
  n('dir-trace', 'Traçabilitat d’accessos', 'control', 'funcio', 'Taula de qui ha entrat, amb correu, hora d’entrada i temps dins.', { roles: ['direccio'] }),
  n('coord-ov', 'L’important d’un cop d’ull', 'control', 'funcio', 'Tauler de Coordinació: 6 KPIs del dia i la llista «Cal actuar».', { roles: COORD }),
  n('coord-act', 'Llista «Cal actuar»', 'control', 'funcio', 'Cites en conflicte, anul·lades per revisar i pacients que demanen un canvi.', { roles: COORD }),
  n('resp-ov', 'La teva àrea d’un cop d’ull', 'control', 'funcio', 'Tauler del Responsable Metge: 5 KPIs dels seus grups (NPS) i les 3 properes cites d’avui.', { roles: ['responsable'] }),
  n('changes', 'Canvis', 'control', 'pantalla', 'Cada persona marca «OK» als canvis que ha comprovat; s’obre des del símbol «Canvis».', { route: '/canvis', roles: ALL }),
  n('changes-hist', 'Històric de comprovacions', 'control', 'funcio', 'Qui ha comprovat cada canvi i quan, per dia.', { roles: ALL }),

  // Agenda
  n('agenda', 'Agenda', 'agenda', 'pantalla', 'Cites de cada recurs per dia o per setmana. El Responsable Metge només veu la seva secció.', { route: '/agenda' }),
  n('ag-day', 'Vista per dia', 'agenda', 'funcio', 'Columnes per recurs i files d’hora, amb les cites i els forats.'),
  n('ag-week', 'Vista per setmana', 'agenda', 'funcio', 'Setmana sencera per recurs; des d’aquí es confirmen les arribades.'),
  n('ag-filters', 'Filtres de l’agenda', 'agenda', 'funcio', 'Estudi, recurs i secció.'),
  n('ag-block', 'Bloc de cita', 'agenda', 'comu', 'Targeta de la cita amb pacient, prova, estat i icona de telèfon si és telefònica.'),
  n('ag-reserved', 'Espais reservats', 'agenda', 'funcio', 'Destaca els espais reservats per a una visita.'),
  n('ag-panel', 'Panell de la cita', 'agenda', 'funcio', 'Detall de la cita seleccionada: pacient, estudi, imprevistos relacionats i botó Moure.'),
  n('ag-move', 'Moure la cita', 'agenda', 'funcio', 'Diàleg amb ±1 dia, ±1 setmana, ±30 min, motiu obligatori i avís si trenca una regla.', { roles: COORD }),
  n('ag-check', 'Comprovació del canvi', 'agenda', 'funcio', 'Abans de moure, comprova les regles de l’estudi i els conflictes.', { roles: COORD }),
  n('ag-free', 'Forats lliures', 'agenda', 'funcio', 'Caselles verdes «+ Lliure» per obrir una cita nova.', { roles: COORD }),
  n('ag-new', 'Cita nova', 'agenda', 'funcio', 'Tria pacient, prova, professional i tipus (presencial o telefònica), amb motiu.', { roles: COORD }),

  n('ag-avail', 'Disponibilitat d’equips i sales del dia', 'agenda', 'funcio', 'Fulla «Equips i sales» de l’Agenda i també a Dispositius mèdics: cada equip i sala amb horari, cites, hores lliures i si està avariat.'),
  n('ag-breakdown', 'Marcar avaria i alliberar el metge', 'agenda', 'funcio', 'Posa un equip o sala fora de servei una franja i, si es tria, anul·la les cites afectades perquè l’agenda del metge quedi lliure.', { roles: ['responsable', 'coordinacio'] }),

  // Imprevistos
  n('inc-list', 'Imprevistos', 'imprev', 'pantalla', 'Llista dels imprevistos oberts i històric.', { route: '/imprevistos' }),
  n('inc-row', 'Fila d’imprevist', 'imprev', 'comu', 'Urgència, cites afectades, estat i botó per recordar.'),
  n('inc-history', 'Històric d’imprevistos', 'imprev', 'funcio', 'Imprevistos i incidències resolts, rebutjats i oberts, amb cerca.'),
  n('inc-detail', 'Resoldre imprevist', 'imprev', 'pantalla', 'Detall d’un imprevist: causa, alternatives, decisió i accions.', { route: '/imprevistos/E01' }),
  n('inc-cause', 'Causa', 'imprev', 'funcio', 'Què ha passat (avaria, baixa…) i a qui afecta.'),
  n('inc-alt', 'Alternatives', 'imprev', 'funcio', 'Taula d’opcions per recol·locar les cites afectades, amb mètriques.'),
  n('inc-decide', 'Aprovar o rebutjar', 'imprev', 'funcio', 'Triar alternativa i avisar els participants, o rebutjar-les amb motiu.', { roles: COORD }),
  n('inc-recalc', 'Buscar opcions de nou', 'imprev', 'funcio', 'Recalcula les alternatives.', { roles: COORD }),
  n('inc-remind', 'Recordar', 'imprev', 'funcio', 'Envia un recordatori de la decisió pendent.', { roles: COORD }),
  n('inc-actions', 'Accions suggerides', 'imprev', 'funcio', 'Accions manuals quan no hi ha solució automàtica (cas E05).', { roles: COORD }),
  n('inc-metrics', 'Mètriques d’impacte', 'imprev', 'comu', 'Dies de retard, finestres complertes i participants afectats.'),

  // Pacients
  n('pat-list', 'Pacients', 'pacients', 'pantalla', 'Llista de pacients amb fase, progrés i filtre per fase.', { route: '/participants' }),
  n('pat-table', 'Taula de pacients', 'pacients', 'funcio', 'Una fila per pacient amb estudi, fase i propera visita.'),
  n('pat-review', 'Marcar com a revisat', 'pacients', 'funcio', 'Coordinació marca els pacients revisats avui.', { roles: COORD }),
  n('pat-file', 'Fitxa del pacient', 'pacients', 'pantalla', 'Una sola pàgina: línia de temps, avisos i taula de visites.', { route: '/participants/P001' }),
  n('pat-timeline', 'Línia de temps', 'pacients', 'funcio', 'Visites de l’estudi sobre el calendari, amb les finestres.'),
  n('pat-alerts', 'Avisos del pacient', 'pacients', 'funcio', 'Imprevistos oberts que afecten aquest pacient.'),
  n('pat-visits', 'Taula de visites', 'pacients', 'funcio', 'Columnes: Registre, Tancament visita, Informe i Document de l’informe.'),
  n('pat-registre', 'Registre de la visita', 'pacients', 'funcio', 'Formulari: professional, constants, esdeveniments adversos, medicació, següent pas i observacions.'),
  n('pat-finish', 'Acabar la visita', 'pacients', 'funcio', 'Deixa la visita en «Visita acabada», amb resum de només lectura.'),
  n('pat-pdf', 'Imprimir en PDF', 'pacients', 'funcio', 'Descarrega el registre de la visita en PDF (només un cop acabada).'),
  n('pat-close', 'Tancament de la visita', 'pacients', 'funcio', 'Check de visita tancada amb el nom de qui la tanca.'),
  n('pat-report', 'Informe rebut', 'pacients', 'funcio', 'Data de recepció de l’informe o botó «Marcar rebut».'),
  n('pat-doc', 'Document de l’informe', 'pacients', 'funcio', 'Obre el document d’exemple de l’informe.'),

  // Gestió de metges
  n('doc', 'Gestió de metges', 'metges', 'pantalla', 'Targetes per professional amb volum de feina i pacients assignats.', { route: '/metges', roles: NO_RESP }),
  n('doc-cards', 'Volum de feina', 'metges', 'funcio', 'Càrrega de cada professional i avís de sobrecàrrega.'),
  n('doc-leave', 'Baixa i alta', 'metges', 'funcio', 'Marcar de baixa amb motiu i data, o donar d’alta.'),
  n('doc-reassign', 'Reassignar pacients', 'metges', 'funcio', 'Passar pacients d’un professional a un altre, amb prioritat alta o normal.'),
  n('doc-edit', 'Modificar la targeta', 'metges', 'funcio', 'Editar les dades del professional.'),
  n('doc-log', 'Canvis de la gestió', 'metges', 'funcio', 'Historial de baixes, altes i reassignacions.'),
  n('doc-filter', 'Filtre per secció', 'metges', 'funcio', 'Neurologia, Neuropsicologia, Infermeria o totes.'),

  // Capacitat
  n('cap', 'Dispositius mèdics', 'capacitat', 'pantalla', 'Ocupació d’equips i sales, horari per equip i disponibilitat per secció.', { route: '/capacitat' }),
  n('cap-groups', 'Equips i sales', 'capacitat', 'funcio', 'Targetes d’equips (PET, RM, cadires d’infusió) i sales amb ocupat, lliure i anul·lat.'),
  n('cap-days', 'Dies de la setmana', 'capacitat', 'funcio', 'Xips per triar el dia.'),
  n('cap-cancel', 'Anul·lar una cita', 'capacitat', 'funcio', 'Anul·la una cita de l’equip amb motiu.', { roles: COORD }),
  n('cap-alert', 'Alerta d’anul·lacions', 'capacitat', 'funcio', 'Avís destacat quan hi ha cites anul·lades per revisar.'),
  n('cap-reviewed', 'Treta i revisada', 'capacitat', 'funcio', 'Check amb el nom de qui ho revisa, i registre d’anul·lacions revisades.'),
  n('cap-schedule', 'Horari per dia i equip', 'capacitat', 'funcio', 'Pestanyes PET 1 / RM 1 amb ocupats, lliures i en risc; graella de dies per hores.'),
  n('cap-drag', 'Moure a…', 'capacitat', 'funcio', 'Arrossegar o «Moure a» una cita dins l’horari de l’equip.', { roles: COORD }),
  n('cap-sections', 'Disponibilitat per secció', 'capacitat', 'funcio', 'Taula de les seccions al final de la pàgina, amb els seus imprevistos.'),
  n('cap-block', 'Avaria o tancament', 'capacitat', 'funcio', 'Bloquejar un recurs un dia, amb previsualització de les cites afectades.', { roles: ['responsable', 'coordinacio'] }),

  // Estudis
  n('stu', 'Estudis', 'estudis', 'pantalla', 'Llista d’estudis amb versió, pacients, període i estat.', { route: '/estudis', roles: NO_RESP }),
  n('stu-table', 'Llista d’estudis', 'estudis', 'funcio', 'Actius, per revisar, esborranys i arxivats.'),
  n('stu-soa', 'Taula de proves', 'estudis', 'funcio', 'Proves de cada visita (obligatòria, opcional, no es fa) i finestres en dies.'),
  n('stu-rules', 'Regles obligatòries', 'estudis', 'funcio', 'Es comproven a cada canvi d’agenda.'),
  n('stu-shared', 'Recursos compartits', 'estudis', 'funcio', 'Equips compartits entre estudis (p. ex. la PET).'),
  n('stu-request', 'Petició d’inclusió d’estudi', 'estudis', 'pantalla', 'Sol·licitud, revisió i enviament (referència PIE-2027-xxx, pendent d’aprovació). No importa res.', { route: '/estudis/importar', roles: COORD }),
  n('stu-import', 'Importar estudi (JSON)', 'estudis', 'funcio', 'Pujar el protocol, revisar-lo i activar-lo (flux antic, amb ?estudi=).', { roles: COORD }),
  n('stu-activate', 'Activar l’estudi', 'estudis', 'funcio', 'Tria la data d’inici; queda al registre.', { roles: COORD }),
  n('stu-draft', 'Desar com a esborrany', 'estudis', 'funcio', 'Guardar la importació per continuar-la després.', { roles: COORD }),
  n('stu-it', 'Avisar l’informàtic', 'estudis', 'funcio', 'Per assaig: afegir, modificar o eliminar un procés, amb historial d’avisos enviats.'),

  // Registre
  n('aud', 'Registre', 'registre', 'pantalla', 'Tot el que ha canviat: qui, quan, què i a qui afecta. No es pot editar ni esborrar.', { route: '/registre' }),
  n('aud-filters', 'Filtres del registre', 'registre', 'funcio', 'Període, participant i qui.'),
  n('aud-detail', 'Detall del registre', 'registre', 'funcio', 'Abans, després, motiu, impacte i validació humana; enllaç a l’imprevist.'),
  n('aud-csv', 'Exportar en CSV', 'registre', 'funcio', 'Descarrega el registre filtrat.'),
  n('aud-tabs', 'Pestanyes', 'registre', 'funcio', 'Canvis, Accessos i Càrrega de recursos.'),

  // Xat
  n('chat', 'Xat', 'xat', 'pantalla', 'Missatges amb pacients, amb l’equip mèdic i amb exteriors de cada assaig.', { route: '/chat' }),
  n('chat-pat', 'Xat amb el pacient', 'xat', 'funcio', 'Una conversa per pacient, amb el nombre de missatges per confirmar.'),
  n('chat-confirm', 'Confirmar lectura', 'xat', 'funcio', 'Cada missatge del pacient s’ha de confirmar en llegir-lo; queda el nom de qui el confirma i la data.'),
  n('chat-team', 'Xat amb l’equip mèdic', 'xat', 'funcio', 'Converses internes: tota la unitat, Neurologia, Infermeria.'),
  n('chat-ext', 'Xat amb exteriors', 'xat', 'funcio', 'Promotor, CRO, laboratoris, farmàcia… per assaig, amb filtre d’assaig.'),
  n('chat-add', 'Afegir persona', 'xat', 'funcio', 'Afegeix més gent al xat d’exteriors segons l’assaig i els implicats.'),
  n('chat-send', 'Enviar missatge', 'xat', 'funcio', 'Escriure i enviar a la conversa oberta.'),

  // Dades
  n('mock', 'API simulada', 'dades', 'dada', 'Respon totes les crides de la web dins del navegador, amb dades sintètiques. En recarregar torna a l’inici.', { roles: ALL }),
  n('api-session', 'Sessió', 'dades', 'dada', 'Entrar i dades de la sessió (usuari, imprevistos oberts, data).', { roles: ALL }),
  n('api-incidents', 'Imprevistos (API)', 'dades', 'dada', 'Llistar, detall, aprovar, rebutjar, recalcular, recordar i accions.', { roles: ALL }),
  n('api-agenda', 'Agenda (API)', 'dades', 'dada', 'Cites per període i estudi.', { roles: ALL }),
  n('api-appointments', 'Cites (API)', 'dades', 'dada', 'Comprovar moviment, moure, crear i anul·lar cites.', { roles: ALL }),
  n('api-participants', 'Pacients (API)', 'dades', 'dada', 'Llista, fitxa i marcar revisat.', { roles: ALL }),
  n('api-capacity', 'Capacitat (API)', 'dades', 'dada', 'Ocupació per setmanes, seccions i bloquejos.', { roles: ALL }),
  n('api-studies', 'Estudis (API)', 'dades', 'dada', 'Estudis, importació, esborrany i activació.', { roles: ALL }),
  n('api-audit', 'Registre (API)', 'dades', 'dada', 'Entrades del registre amb filtres.', { roles: ALL }),
  n('api-forms', 'Formularis de visita (API)', 'dades', 'dada', 'Desar, esdeveniments adversos i validar.', { roles: ALL }),
  n('demo-store', 'Memòria local de la demo', 'dades', 'dada', 'Metges, registres de visita, comprovacions de canvis, passos fets… mentre la pàgina és oberta.', { roles: ALL }),
  n('patients-lib', 'Noms dels pacients', 'dades', 'dada', 'Noms fictius P001 Maria Puig … P010 Jordi Vila.', { roles: ALL }),

  // El meu dia
  n('myday', 'El meu dia', 'meudia', 'pantalla', 'Pantalla del rol Professional (Neurologia 1). El codi hi és, però aquest rol ja no surt a l’entrada.', { route: '/el-meu-dia', roles: [] }),
  n('visit-form', 'Formulari de visita', 'meudia', 'funcio', 'Es desa sol mentre s’escriu.', { roles: [] }),
  n('validate', 'Validar la visita', 'meudia', 'funcio', 'Tanca i valida la visita feta.', { roles: [] }),
  n('adverse', 'Esdeveniments adversos', 'meudia', 'funcio', 'Afegir un esdeveniment advers a la visita.', { roles: [] }),
]

const e = (kind: EdgeKind, from: string, ...to: string[]): MapEdge[] => to.map((t) => ({ from, to: t, kind }))

export const EDGES: MapEdge[] = [
  // Accés de cada rol
  ...e('acces', 'rol-coord', 'control', 'agenda', 'inc-list', 'pat-list', 'doc', 'cap', 'stu', 'aud', 'changes', 'coord-ov', 'stu-request'),
  ...e('acces', 'rol-resp', 'control', 'agenda', 'inc-list', 'pat-list', 'cap', 'aud', 'changes', 'resp-ov', 'cap-block'),
  ...e('acces', 'rol-dir', 'control', 'agenda', 'inc-list', 'pat-list', 'doc', 'cap', 'stu', 'aud', 'changes', 'dir-dash'),
  ...e('conte', 'login', 'rol-dir', 'rol-resp', 'rol-coord', 'login-modal', 'logo-sp'),
  ...e('usa', 'login-modal', 'access-log', 'api-session'),
  ...e('usa', 'logout', 'access-log'),
  ...e('conte', 'permisos', 'guards'),
  ...e('usa', 'permisos', 'rol-dir', 'rol-resp', 'rol-coord'),

  // Navegació
  ...e('conte', 'layout', 'sidebar', 'header', 'guards'),
  ...e('usa', 'layout', 'api-session'),
  ...e('conte', 'sidebar', 'logout', 'logo-sp'),
  ...e('usa', 'sidebar', 'permisos'),
  ...e('enllac', 'sidebar', 'control', 'agenda', 'inc-list', 'pat-list', 'doc', 'cap', 'stu', 'aud'),
  ...e('conte', 'header', 'study-select', 'search', 'alert-symbols', 'header-date', 'user-menu', 'map'),
  ...e('usa', 'user-menu', 'demo-users'),
  ...e('usa', 'search', 'api-agenda', 'api-participants', 'api-studies'),
  ...e('enllac', 'search', 'pat-file', 'agenda'),
  ...e('usa', 'study-select', 'api-studies'),
  ...e('enllac', 'study-select', 'agenda', 'pat-list', 'aud'),
  ...e('usa', 'alert-symbols', 'api-audit', 'demo-store', 'permisos'),
  ...e('enllac', 'alert-symbols', 'inc-list', 'doc', 'changes'),

  // Centre de control
  ...e('conte', 'control', 'guide', 'dir-dash', 'coord-ov', 'resp-ov'),
  ...e('conte', 'guide', 'pending-chips'),
  ...e('usa', 'guide', 'demo-store', 'permisos'),
  ...e('enllac', 'guide', 'inc-list', 'agenda', 'pat-list', 'cap', 'doc', 'aud', 'stu'),
  ...e('conte', 'dir-dash', 'dir-kpi', 'dir-chart', 'dir-tracking', 'dir-centre', 'dir-reports', 'dir-trace'),
  ...e('usa', 'dir-trace', 'access-log'),
  ...e('conte', 'coord-ov', 'coord-act'),
  ...e('usa', 'coord-ov', 'api-agenda', 'api-participants', 'api-studies', 'demo-store'),
  ...e('enllac', 'coord-act', 'agenda', 'cap-groups'),
  ...e('usa', 'resp-ov', 'api-agenda', 'api-capacity', 'api-studies', 'patients-lib'),
  ...e('conte', 'changes', 'changes-hist'),
  ...e('usa', 'changes', 'api-audit', 'demo-store', 'patients-lib'),

  // Agenda
  ...e('conte', 'agenda', 'ag-day', 'ag-week', 'ag-filters', 'ag-panel', 'ag-reserved', 'ag-free'),
  ...e('conte', 'ag-day', 'ag-block'),
  ...e('conte', 'ag-week', 'ag-block'),
  ...e('conte', 'ag-panel', 'ag-move'),
  ...e('conte', 'ag-move', 'ag-check'),
  ...e('conte', 'ag-free', 'ag-new'),
  ...e('conte', 'ag-day', 'ag-avail'),
  ...e('conte', 'ag-avail', 'ag-breakdown'),
  ...e('usa', 'ag-breakdown', 'api-capacity', 'api-appointments'),
  ...e('enllac', 'ag-breakdown', 'inc-list'),
  ...e('usa', 'agenda', 'api-agenda', 'api-participants', 'api-studies', 'permisos'),
  ...e('usa', 'ag-panel', 'api-incidents', 'api-participants'),
  ...e('usa', 'ag-check', 'api-appointments'),
  ...e('usa', 'ag-move', 'api-appointments'),
  ...e('usa', 'ag-new', 'api-appointments', 'api-participants', 'patients-lib'),
  ...e('usa', 'ag-check', 'stu-rules'),
  ...e('enllac', 'ag-panel', 'pat-file', 'inc-detail'),

  // Imprevistos
  ...e('conte', 'inc-list', 'inc-row', 'inc-history'),
  ...e('conte', 'inc-row', 'inc-remind'),
  ...e('enllac', 'inc-row', 'inc-detail'),
  ...e('conte', 'inc-detail', 'inc-cause', 'inc-alt', 'inc-decide', 'inc-recalc', 'inc-actions'),
  ...e('conte', 'inc-alt', 'inc-metrics'),
  ...e('usa', 'inc-list', 'api-incidents'),
  ...e('usa', 'inc-detail', 'api-incidents', 'api-participants', 'api-studies'),
  ...e('usa', 'inc-decide', 'api-incidents', 'inc-metrics'),
  ...e('usa', 'inc-recalc', 'api-incidents'),
  ...e('usa', 'inc-remind', 'api-incidents'),
  ...e('usa', 'inc-actions', 'api-incidents'),
  ...e('usa', 'inc-history', 'patients-lib'),
  ...e('enllac', 'inc-decide', 'aud'),

  // Pacients
  ...e('conte', 'pat-list', 'pat-table'),
  ...e('conte', 'pat-table', 'pat-review'),
  ...e('enllac', 'pat-table', 'pat-file'),
  ...e('conte', 'pat-file', 'pat-timeline', 'pat-alerts', 'pat-visits'),
  ...e('conte', 'pat-visits', 'pat-registre', 'pat-close', 'pat-report', 'pat-doc'),
  ...e('conte', 'pat-registre', 'pat-finish'),
  ...e('conte', 'pat-finish', 'pat-pdf'),
  ...e('usa', 'pat-list', 'api-participants', 'api-studies'),
  ...e('usa', 'pat-review', 'api-participants'),
  ...e('usa', 'pat-file', 'api-participants', 'api-studies', 'patients-lib'),
  ...e('usa', 'pat-alerts', 'api-incidents'),
  ...e('usa', 'pat-registre', 'demo-store', 'doc-cards'),
  ...e('usa', 'pat-close', 'demo-store'),
  ...e('usa', 'pat-report', 'demo-store'),
  ...e('enllac', 'pat-alerts', 'inc-detail'),

  // Metges
  ...e('conte', 'doc', 'doc-cards', 'doc-leave', 'doc-reassign', 'doc-edit', 'doc-log', 'doc-filter'),
  ...e('usa', 'doc', 'demo-store', 'patients-lib'),
  ...e('enllac', 'doc-leave', 'alert-symbols'),

  // Capacitat
  ...e('conte', 'cap', 'cap-groups', 'cap-schedule', 'cap-sections', 'ag-avail'),
  ...e('conte', 'cap-groups', 'cap-days', 'cap-cancel', 'cap-alert', 'cap-reviewed'),
  ...e('conte', 'cap-schedule', 'cap-drag'),
  ...e('conte', 'cap-sections', 'cap-block'),
  ...e('usa', 'cap', 'api-capacity', 'api-studies'),
  ...e('usa', 'cap-groups', 'api-agenda', 'demo-store', 'patients-lib'),
  ...e('usa', 'cap-cancel', 'api-appointments'),
  ...e('usa', 'cap-reviewed', 'demo-store'),
  ...e('usa', 'cap-drag', 'ag-move'),
  ...e('usa', 'cap-groups', 'ag-move'),
  ...e('usa', 'cap-block', 'api-capacity', 'api-agenda'),
  ...e('enllac', 'cap-sections', 'inc-row'),
  ...e('enllac', 'cap-block', 'inc-list'),

  // Estudis
  ...e('conte', 'stu', 'stu-table', 'stu-soa', 'stu-shared', 'stu-it'),
  ...e('conte', 'stu-soa', 'stu-rules'),
  ...e('enllac', 'stu', 'stu-request'),
  ...e('conte', 'stu-request', 'stu-import'),
  ...e('conte', 'stu-import', 'stu-activate', 'stu-draft'),
  ...e('usa', 'stu', 'api-studies'),
  ...e('usa', 'stu-import', 'api-studies'),
  ...e('usa', 'stu-activate', 'api-studies'),
  ...e('usa', 'stu-draft', 'api-studies'),
  ...e('usa', 'stu-it', 'demo-store'),
  ...e('enllac', 'stu-activate', 'aud'),

  // Registre
  ...e('conte', 'aud', 'aud-tabs', 'aud-filters', 'aud-detail', 'aud-csv'),
  ...e('usa', 'aud', 'api-audit', 'api-participants', 'api-studies'),
  ...e('enllac', 'aud-detail', 'inc-detail'),

  // Xat
  ...e('acces', 'rol-coord', 'chat'),
  ...e('acces', 'rol-resp', 'chat'),
  ...e('acces', 'rol-dir', 'chat'),
  ...e('conte', 'chat', 'chat-pat', 'chat-team', 'chat-ext', 'chat-send'),
  ...e('conte', 'chat-pat', 'chat-confirm'),
  ...e('conte', 'chat-ext', 'chat-add'),
  ...e('usa', 'chat', 'demo-store', 'patients-lib', 'demo-users'),
  ...e('usa', 'chat-ext', 'api-studies'),
  ...e('enllac', 'sidebar', 'chat'),

  // Dades
  ...e('conte', 'mock', 'api-session', 'api-incidents', 'api-agenda', 'api-appointments', 'api-participants', 'api-capacity', 'api-studies', 'api-audit', 'api-forms'),

  // El meu dia
  ...e('conte', 'myday', 'visit-form'),
  ...e('conte', 'visit-form', 'validate', 'adverse'),
  ...e('usa', 'myday', 'api-agenda', 'api-forms', 'api-studies'),
  ...e('usa', 'visit-form', 'api-forms'),
  ...e('usa', 'validate', 'api-forms'),
  ...e('usa', 'adverse', 'api-forms'),
]

/** Rols de cada node: els seus, o els de la pantalla que el conté, o els dels rols que hi tenen accés. */
export function resolveRoles(): Map<string, RoleKey[]> {
  const result = new Map<string, RoleKey[]>()
  const byId = new Map(NODES.map((node) => [node.id, node]))
  const roleOf: Record<string, RoleKey> = { 'rol-dir': 'direccio', 'rol-resp': 'responsable', 'rol-coord': 'coordinacio' }
  for (const node of NODES) if (node.roles) result.set(node.id, node.roles)
  for (const edge of EDGES) {
    if (edge.kind !== 'acces') continue
    const node = byId.get(edge.to)
    if (!node || node.roles) continue
    const list = result.get(edge.to) ?? []
    if (!list.includes(roleOf[edge.from]!)) result.set(edge.to, [...list, roleOf[edge.from]!])
  }
  // Hereta per «conté», en diverses passades fins que no canvia res.
  for (let pass = 0; pass < 6; pass++) {
    for (const edge of EDGES) {
      if (edge.kind !== 'conte' || result.has(edge.to)) continue
      const parent = result.get(edge.from)
      if (parent) result.set(edge.to, parent)
    }
  }
  for (const node of NODES) if (!result.has(node.id)) result.set(node.id, ALL)
  return result
}
